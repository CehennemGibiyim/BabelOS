import test from "node:test";
import assert from "node:assert/strict";
import { parseWebAddress, youtubeVideoEmbed } from "../src/os/webAddress";

test("web addresses accept HTTP(S) and reject active or credentialed URLs", () => {
  assert.equal(parseWebAddress("example.com/path?q=1"), "https://example.com/path?q=1");
  assert.equal(parseWebAddress("http://localhost:8080/"), "http://localhost:8080/");
  for (const value of ["", "javascript:alert(1)", "data:text/html,hello", "file:///etc/passwd", "ftp://example.com", "https://user:password@example.com", "https://example.com/\nfoo", "two words"]) {
    assert.throws(() => parseWebAddress(value), value);
  }
});


test("only legitimate single-video YouTube addresses become embedded players", () => {
  const result = "https://www.youtube-nocookie.com/embed/abcdefghijk";
  for (const url of ["https://www.youtube.com/watch?v=abcdefghijk&t=5", "https://youtu.be/abcdefghijk", "https://m.youtube.com/shorts/abcdefghijk", "https://youtube.com/live/abcdefghijk"]) assert.equal(youtubeVideoEmbed(url), result);
  for (const url of ["https://youtube.com/", "https://youtube.com/watch?v=bad", "https://youtube.com.evil.test/watch?v=abcdefghijk", "http://youtube.com/watch?v=abcdefghijk", "https://youtu.be/abcdefghijk/extra"]) assert.equal(youtubeVideoEmbed(url), null);
});
