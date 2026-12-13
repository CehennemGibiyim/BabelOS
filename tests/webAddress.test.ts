import test from "node:test";
import assert from "node:assert/strict";
import { parseWebAddress } from "../src/os/webAddress";

test("web addresses accept HTTP(S) and reject active or credentialed URLs", () => {
  assert.equal(parseWebAddress("example.com/path?q=1"), "https://example.com/path?q=1");
  assert.equal(parseWebAddress("http://localhost:8080/"), "http://localhost:8080/");
  for (const value of ["", "javascript:alert(1)", "data:text/html,hello", "file:///etc/passwd", "ftp://example.com", "https://user:password@example.com", "https://example.com/\nfoo", "two words"]) {
    assert.throws(() => parseWebAddress(value), value);
  }
});
