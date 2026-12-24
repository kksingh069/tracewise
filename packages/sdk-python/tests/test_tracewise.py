"""Tests for the Python SDK, against a small local stand-in for the Tracewise API.

Run:  python -m unittest discover -s tests
"""
import asyncio
import json
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer

from tracewise import Tracewise, classify, redact


class FakeApi(BaseHTTPRequestHandler):
    received = []
    replies = []  # status codes to answer with, in order; then 202

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["content-length"])))
        FakeApi.received.append({"auth": self.headers["authorization"], "path": self.path, "traces": body["traces"]})
        status = FakeApi.replies.pop(0) if FakeApi.replies else 202
        self.send_response(status)
        self.end_headers()
        self.wfile.write(b"{}")

    def log_message(self, *args):
        pass


class RateLimited(Exception):
    status_code = 429


class TestTracewise(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = HTTPServer(("127.0.0.1", 0), FakeApi)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.url = f"http://127.0.0.1:{cls.server.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()

    def setUp(self):
        FakeApi.received.clear()
        FakeApi.replies.clear()
        self.tw = Tracewise(api_key="tw_live_test", endpoint=self.url, flush_interval=60, retries=1)

    def sent(self):
        self.tw.flush()
        return [t for r in FakeApi.received for t in r["traces"]]

    def test_a_fallback_is_recorded_with_every_model_tried(self):
        def call(model):
            if model == "gemini-3.8-flash":
                raise RateLimited("Resource exhausted: quota")
            return {"text": "plan", "usage": (812, 240)}

        with self.tw.trace("roadmap_draft", user="usr_1", prompt_version="planner v2", tags={"plan": "pro"}) as span:
            span.set_input({"prompt": "Learn SQL"})
            for model in ["gemini-3.8-flash", "gemini-3.7-flash"]:
                try:
                    answer = span.attempt(model, lambda: call(model), provider="gemini", tokens=lambda r: r["usage"])
                    break
                except RateLimited:
                    continue
            span.set_output(answer["text"])

        [t] = self.sent()
        self.assertEqual(t["status"], "fallback")
        self.assertEqual(t["finalModel"], "gemini-3.7-flash")
        self.assertEqual([a["ok"] for a in t["attempts"]], [False, True])
        self.assertEqual(t["attempts"][0]["errorCode"], "rate_limit")
        self.assertEqual(t["attempts"][0]["httpStatus"], 429)
        self.assertEqual((t["tokensIn"], t["tokensOut"]), (812, 240))
        self.assertEqual(t["userRef"], "usr_1")
        self.assertEqual(t["promptVersion"], "planner v2")
        self.assertEqual(t["tags"], {"plan": "pro"})
        self.assertEqual(t["output"], "plan")
        self.assertTrue(t["startedAt"].endswith("Z"))
        self.assertEqual(FakeApi.received[0]["auth"], "Bearer tw_live_test")
        self.assertEqual(FakeApi.received[0]["path"], "/v1/ingest/traces")

    def test_success_and_error(self):
        with self.tw.trace("ok") as span:
            span.attempt("m1", lambda: "hi")
        with self.assertRaises(ValueError):  # your exception comes through unchanged
            with self.tw.trace("broken") as span:
                span.attempt("m1", lambda: (_ for _ in ()).throw(ValueError("boom")))
        ok, bad = self.sent()
        self.assertEqual(ok["status"], "success")
        self.assertEqual(bad["status"], "error")
        self.assertEqual(bad["error"], "boom")
        self.assertIsNone(bad["finalModel"])

    def test_private_data_is_masked_before_sending(self):
        with self.tw.trace("support", input={"msg": "mail me at a@b.com or +91 98765 43210", "api_key": "x"}) as span:
            span.set_output("key AIzaSyA1234567890abcdefghijklmnopqrstu and date 2026-12-24")
        [t] = self.sent()
        self.assertEqual(t["input"]["msg"], "mail me at [email] or [phone]")
        self.assertEqual(t["input"]["api_key"], "[secret]")
        self.assertEqual(t["output"], "key [secret] and date 2026-12-24")

    def test_no_key_means_nothing_is_sent_and_nothing_breaks(self):
        tw = Tracewise(api_key=None, endpoint=self.url)
        with tw.trace("x") as span:
            self.assertEqual(span.attempt("m", lambda: 42), 42)
        tw.flush()
        self.assertEqual(FakeApi.received, [])

    def test_tracewise_being_down_never_raises(self):
        tw = Tracewise(api_key="tw_live_test", endpoint="http://127.0.0.1:9", retries=0, timeout=0.5)
        with tw.trace("x") as span:
            span.attempt("m", lambda: 1)
        tw.flush()  # no exception

    def test_retries_on_server_error_but_not_on_bad_request(self):
        FakeApi.replies.extend([503])
        with self.tw.trace("retry"):
            pass
        self.tw.flush()
        self.assertEqual(len(FakeApi.received), 2)  # 503, then 202
        FakeApi.received.clear()
        FakeApi.replies.extend([400])
        with self.tw.trace("bad"):
            pass
        self.tw.flush()
        self.assertEqual(len(FakeApi.received), 1)  # 400 is not retried

    def test_decorator_records_return_value_and_passes_span(self):
        @self.tw.traced("summarise", prompt_version="v1")
        def summarise(text, span=None):
            span.set_user("usr_9")
            return span.attempt("gemini-3.5-flash-lite", lambda: text.upper(), provider="gemini")

        self.assertEqual(summarise("hello"), "HELLO")
        [t] = self.sent()
        self.assertEqual((t["name"], t["output"], t["userRef"], t["promptVersion"]), ("summarise", "HELLO", "usr_9", "v1"))

    def test_async(self):
        async def model_call():
            await asyncio.sleep(0)
            return "async answer"

        async def main():
            async with self.tw.trace("async_call") as span:
                return await span.attempt_async("m", model_call)

        self.assertEqual(asyncio.run(main()), "async answer")
        [t] = self.sent()
        self.assertEqual(t["status"], "success")

    def test_big_queues_go_in_several_requests(self):
        # A big max_batch, so the background thread doesn't send part of the queue early.
        self.tw = Tracewise(api_key="tw_live_test", endpoint=self.url, flush_interval=60, max_batch=10_000)
        for i in range(130):
            with self.tw.trace(f"t{i}"):
                pass
        self.assertEqual(len(self.sent()), 130)
        self.assertEqual([len(r["traces"]) for r in FakeApi.received], [100, 30])

    def test_background_thread_sends_without_flush(self):
        tw = Tracewise(api_key="tw_live_test", endpoint=self.url, flush_interval=0.1)
        with tw.trace("bg"):
            pass
        for _ in range(50):
            if FakeApi.received:
                break
            threading.Event().wait(0.05)
        self.assertEqual(FakeApi.received[0]["traces"][0]["name"], "bg")

    def test_classify_and_redact_helpers(self):
        self.assertEqual(classify(TimeoutError("timed out"))["errorCode"], "timeout")
        self.assertEqual(classify(Exception("boom"))["errorCode"], "error")
        self.assertEqual(redact(["Bearer abcdefghijklmnopqrstu"]), ["Bearer [secret]"])

    def test_endpoint_none_means_the_default(self):
        from tracewise.client import DEFAULT_ENDPOINT
        tw = Tracewise(api_key="tw_live_test", endpoint=None)
        self.assertEqual(tw.endpoint, DEFAULT_ENDPOINT.rstrip("/"))


if __name__ == "__main__":
    unittest.main()
