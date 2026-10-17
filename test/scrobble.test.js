import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import { md5 } from "../md5.js";
import { Listening, lastFmBody, lastFmSignature, lastFmTrackParams, listenBrainzRequest, scrobbleAfter } from "../scrobble.js";

describe("md5", () => {
  it("matches the reference values", () => {
    assert.equal(md5(""), "d41d8cd98f00b204e9800998ecf8427e");
    assert.equal(md5("abc"), "900150983cd24fb0d6963f7d28e17f72");
    assert.equal(md5("The quick brown fox jumps over the lazy dog"), "9e107d9d372bb6826bd81d3542a419d6");
  });

  it("agrees with Node's MD5 on other text, lengths and characters", () => {
    for (const text of ["Ü", "Björk – Jóga", "x".repeat(55), "x".repeat(56), "x".repeat(64), "x".repeat(1000), "🎵 ♫"]) {
      assert.equal(md5(text), createHash("md5").update(text, "utf8").digest("hex"), text.slice(0, 20));
    }
  });
});

describe("scrobbleAfter", () => {
  it("counts half a track, four minutes at most, nothing under 30 seconds", () => {
    assert.equal(scrobbleAfter(200), 100);
    assert.equal(scrobbleAfter(1200), 240);
    assert.equal(scrobbleAfter(25), null);
    assert.equal(scrobbleAfter(null), null);
  });
});

describe("Listening", () => {
  it("says once when a track counts, after the time heard", () => {
    const listening = new Listening();
    listening.start({ title: "Sugar", artist: "Maroon 5", album: "V", videoId: "09R8_2nJtjg", duration: 60 }, 1000);
    let counted = null;
    for (let i = 0; i < 29; i++) assert.equal(listening.tick(true, 60), null);
    assert.equal(listening.tick(false, 60), null);
    counted = listening.tick(true, 60);
    assert.equal(counted.title, "Sugar");
    assert.equal(counted.startedAt, 1000);
    assert.equal(listening.tick(true, 60), null);
  });
});

describe("ListenBrainz", () => {
  it("builds a listen and a now-playing", () => {
    const track = { title: "Sugar", artist: "Maroon 5", album: "V", videoId: "09R8_2nJtjg", duration: 302, startedAt: 1700000000 };
    const [url, request] = listenBrainzRequest("TOKEN", track, "single");
    assert.equal(url, "https://api.listenbrainz.org/1/submit-listens");
    assert.equal(request.headers.Authorization, "Token TOKEN");
    const body = JSON.parse(request.body);
    assert.equal(body.listen_type, "single");
    assert.equal(body.payload[0].listened_at, 1700000000);
    assert.equal(body.payload[0].track_metadata.additional_info.origin_url, "https://music.youtube.com/watch?v=09R8_2nJtjg");
    const now = JSON.parse(listenBrainzRequest("TOKEN", track, "playing_now")[1].body);
    assert.equal(now.payload[0].listened_at, undefined);
  });
});

describe("Last.fm", () => {
  it("signs as Last.fm describes: sorted parameters, the secret, MD5", () => {
    const params = { method: "auth.getSession", api_key: "KEY", token: "TOKEN" };
    assert.equal(lastFmSignature(params, "SECRET"), md5("api_keyKEYmethodauth.getSessiontokenTOKENSECRET"));
    const body = new URLSearchParams(lastFmBody(params, "SECRET"));
    assert.equal(body.get("format"), "json");
    assert.equal(body.get("api_sig"), lastFmSignature(params, "SECRET"));
  });

  it("puts the start time into a scrobble only", () => {
    const track = { title: "Sugar", artist: "Maroon 5", album: "", duration: 302.4, startedAt: 1700000000 };
    const scrobble = lastFmTrackParams("track.scrobble", track, "KEY", "SK");
    assert.equal(scrobble.timestamp, "1700000000");
    assert.equal(scrobble.duration, "302");
    assert.equal(scrobble.album, undefined);
    assert.equal(lastFmTrackParams("track.updateNowPlaying", track, "KEY", "SK").timestamp, undefined);
  });
});
