(function () {
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var RATES = [1, 1.5, 2];
  var RATE_KEY = "podcast-playback-rate";

  function formatAired(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!m) return iso || "";
    var month = MONTHS[Number(m[2]) - 1];
    if (!month) return iso;
    return Number(m[3]) + " " + month + ", " + m[1];
  }

  function clock(at) {
    if (!at) return "";
    var bits = String(at).split(":");
    if (bits.length === 3 && Number(bits[0]) === 0) {
      return String(Number(bits[1])) + ":" + bits[2];
    }
    if (bits.length === 3) return String(Number(bits[0])) + ":" + bits[1] + ":" + bits[2];
    return at;
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function slugFromPath() {
    var parts = location.pathname.split("/").filter(Boolean);
    var i = parts.indexOf("podcasts");
    if (i === -1 || !parts[i + 1]) return "";
    var slug = parts[i + 1];
    if (slug === "index.html" || slug === "episode.html") return "";
    return decodeURIComponent(slug.replace(/\.html$/, ""));
  }

  function clipSrc(slug, file) {
    return "/podcasts/clips/" + encodeURIComponent(slug) + "/" +
      String(file).split("/").map(encodeURIComponent).join("/");
  }

  function loadRate() {
    try {
      var stored = Number(localStorage.getItem(RATE_KEY));
      if (stored === 1 || stored === 1.5 || stored === 2) return stored;
    } catch (e) {}
    return 1.5;
  }

  function saveRate(value) {
    try { localStorage.setItem(RATE_KEY, String(value)); } catch (e) {}
  }

  function rateLabel(value) {
    return (value === 1 ? "1" : String(value)) + "\u00d7";
  }

  var root = document.getElementById("episode");
  var slug = slugFromPath();

  if (!slug) {
    root.textContent = "";
    root.appendChild(el("p", "status", "missing episode."));
    return;
  }

  fetch("/podcasts/episodes/" + encodeURIComponent(slug) + ".json")
    .then(function (res) {
      if (!res.ok) throw new Error("missing");
      return res.json();
    })
    .then(function (episode) { render(episode, slug); })
    .catch(function () {
      root.textContent = "";
      root.appendChild(el("p", "status", "this episode isn’t in the archive."));
    });

  function render(episode, slug) {
    document.title = (episode.title || "podcast") + " — heet tike";
    root.textContent = "";

    root.appendChild(el("h1", null, episode.title || slug));

    var byline = el("div", "byline");
    var credit = [episode.show, episode.episode].filter(Boolean).join(" · ");
    if (credit) byline.appendChild(el("p", null, credit));

    var people = [];
    if (episode.guest) people.push(episode.guest);
    if (episode.host) people.push(episode.host);
    var who = people.join(" · ");
    if (who) byline.appendChild(el("p", null, who));
    var when = formatAired(episode.aired);
    if (when) byline.appendChild(el("p", null, when));
    root.appendChild(byline);

    var clips = episode.clips || [];
    var playlist = clips.length ? mountPlaylist(episode, slug, clips) : null;

    if (episode.source_url) {
      var source = el("a", "out", "original episode ↗");
      source.href = episode.source_url;
      source.target = "_blank";
      source.rel = "noopener";
      root.appendChild(source);
    }

    if (episode.summary) root.appendChild(el("p", "summary", episode.summary));

    addNotes("takes", episode.takes);
    addNotes("recommendations", episode.recommendations);

    if (playlist) mountClipList(clips, playlist);
  }

  function addNotes(title, items) {
    if (!items || !items.length) return;
    root.appendChild(el("h2", "kicker", title));
    var list = el("ul", "notes");
    items.forEach(function (item) {
      list.appendChild(el("li", null, item));
    });
    root.appendChild(list);
  }

  function artistLine(episode) {
    var line = [episode.show, episode.guest].filter(Boolean).join(" · ");
    if (line) return line;
    return episode.host || "";
  }

  function mountPlaylist(episode, slug, clips) {
    var rate = loadRate();
    var current = 0;
    var activeSrc = "";
    var rows = [];
    var primed = false;
    var lastPos = 0;

    var player = el("div", "player");
    var bar = el("div", "player-bar");

    var playAll = el("button", "play-all", "Play all");
    playAll.type = "button";
    playAll.setAttribute("aria-label", "Play all clips");
    bar.appendChild(playAll);

    var rates = el("div", "rates");
    rates.setAttribute("role", "group");
    rates.setAttribute("aria-label", "Playback speed");
    var rateButtons = RATES.map(function (value) {
      var btn = el("button", null, rateLabel(value));
      btn.type = "button";
      btn.setAttribute("data-rate", String(value));
      btn.setAttribute("aria-pressed", "false");
      rates.appendChild(btn);
      btn.addEventListener("click", function () {
        rate = value;
        saveRate(rate);
        paintRates();
        applyRate();
        publishPosition();
      });
      return btn;
    });
    bar.appendChild(rates);

    var pipBtn = el("button", "pip", "PiP");
    pipBtn.type = "button";
    pipBtn.setAttribute("aria-label", "Picture in picture");
    pipBtn.setAttribute("aria-pressed", "false");
    bar.appendChild(pipBtn);
    player.appendChild(bar);

    var now = el("p", "now");
    now.setAttribute("aria-live", "polite");
    player.appendChild(now);

    // One element for the whole episode. Swapping its src on ended keeps
    // Picture-in-Picture attached to the same player.
    var video = document.createElement("video");
    video.controls = true;
    video.preload = "metadata";
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
    enableAutoPip(video);
    player.appendChild(video);
    root.appendChild(player);

    function paintRates() {
      rateButtons.forEach(function (btn) {
        var on = Number(btn.getAttribute("data-rate")) === rate;
        btn.setAttribute("aria-pressed", on ? "true" : "false");
      });
    }

    function applyRate() {
      try { video.defaultPlaybackRate = rate; } catch (e) {}
      try {
        if (video.playbackRate !== rate) video.playbackRate = rate;
      } catch (e) {}
    }

    function pad(clip, index) {
      var n = clip.n || index + 1;
      return (n < 10 ? "0" : "") + n;
    }

    function showNow(clip, index) {
      var hook = clip && clip.hook ? clip.hook : "";
      now.textContent = hook ? pad(clip, index) + "  " + hook : pad(clip, index);
      if (hook) video.setAttribute("aria-label", hook);
    }

    function highlight(index, scroll) {
      rows.forEach(function (row, i) {
        var on = i === index;
        row.classList.toggle("is-current", on);
        var btn = row.querySelector("button");
        if (!btn) return;
        if (on) btn.setAttribute("aria-current", "true");
        else btn.removeAttribute("aria-current");
      });
      if (!scroll || !rows[index] || !rows[index].scrollIntoView) return;
      var reduce = false;
      try {
        reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      } catch (e) {}
      try {
        rows[index].scrollIntoView({
          behavior: reduce ? "auto" : "smooth",
          block: "nearest",
          inline: "nearest"
        });
      } catch (e2) {
        rows[index].scrollIntoView(false);
      }
    }

    function claimAudioSession() {
      try {
        var session = navigator.audioSession;
        if (session && session.type !== "playback") session.type = "playback";
      } catch (e) {}
    }

    function publishMetadata(clip) {
      if (!("mediaSession" in navigator) || typeof MediaMetadata !== "function") return;
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: (clip && clip.hook) || episode.title || "Clip",
          artist: artistLine(episode),
          album: episode.title || episode.show || ""
        });
      } catch (e) {}
    }

    function publishState() {
      if (!("mediaSession" in navigator)) return;
      try {
        navigator.mediaSession.playbackState = video.paused ? "paused" : "playing";
      } catch (e) {}
    }

    function publishPosition() {
      if (!("mediaSession" in navigator) || typeof navigator.mediaSession.setPositionState !== "function") return;
      var duration = video.duration;
      if (!isFinite(duration) || duration <= 0) return;
      var position = video.currentTime;
      if (!isFinite(position) || position < 0) position = 0;
      if (position > duration) position = duration;
      var speed = video.playbackRate;
      if (!isFinite(speed) || speed <= 0) speed = rate || 1;
      try {
        navigator.mediaSession.setPositionState({
          duration: duration,
          playbackRate: speed,
          position: position
        });
      } catch (e) {}
    }

    function seekTo(time) {
      if (!isFinite(time)) return;
      var t = time;
      if (t < 0) t = 0;
      if (isFinite(video.duration) && t > video.duration) t = video.duration;
      try { video.currentTime = t; } catch (e) {}
      publishPosition();
    }

    function setHandler(name, fn) {
      try { navigator.mediaSession.setActionHandler(name, fn); } catch (e) {}
    }

    function bindSession() {
      if (!("mediaSession" in navigator)) return;
      setHandler("play", function () {
        claimAudioSession();
        var pending = video.play();
        if (pending && typeof pending.catch === "function") pending.catch(function () {});
      });
      setHandler("pause", function () { video.pause(); });
      setHandler("nexttrack", function () {
        if (current < clips.length - 1) playFrom(current + 1, false, true);
      });
      setHandler("previoustrack", function () {
        if (video.currentTime > 3) {
          seekTo(0);
          var pending = video.play();
          if (pending && typeof pending.catch === "function") pending.catch(function () {});
          return;
        }
        playFrom(current > 0 ? current - 1 : 0, true, true);
      });
      // Scrubber. Skip ±N handlers stay off: on iOS they replace next/previous.
      setHandler("seekto", function (details) {
        if (!details || typeof details.seekTime !== "number") return;
        seekTo(details.seekTime);
      });
      setHandler("enterpictureinpicture", function () {
        enterPip();
      });
    }

    function canStandardPip() {
      return !!(document.pictureInPictureEnabled && typeof video.requestPictureInPicture === "function");
    }

    function webkitPipSupported() {
      try {
        if (typeof video.webkitSupportsPresentationMode === "function") {
          return !!video.webkitSupportsPresentationMode("picture-in-picture");
        }
      } catch (e) {}
      return typeof video.webkitSetPresentationMode === "function";
    }

    function pipAvailable() {
      return canStandardPip() || webkitPipSupported();
    }

    function inPip() {
      if (document.pictureInPictureElement === video) return true;
      return video.webkitPresentationMode === "picture-in-picture";
    }

    function syncPipButton() {
      var on = inPip();
      pipBtn.setAttribute("aria-pressed", on ? "true" : "false");
    }

    function enterWebkitPip() {
      if (typeof video.webkitSetPresentationMode !== "function") return;
      if (typeof video.webkitSupportsPresentationMode === "function" && !video.webkitSupportsPresentationMode("picture-in-picture")) return;
      try { video.webkitSetPresentationMode("picture-in-picture"); } catch (e) {}
    }

    function enterPip() {
      if (inPip()) return;
      if (canStandardPip()) {
        video.requestPictureInPicture().catch(function () { enterWebkitPip(); });
        return;
      }
      enterWebkitPip();
    }

    function exitPip() {
      if (document.pictureInPictureElement === video && typeof document.exitPictureInPicture === "function") {
        document.exitPictureInPicture().catch(function () {});
        return;
      }
      if (video.webkitPresentationMode === "picture-in-picture" && typeof video.webkitSetPresentationMode === "function") {
        try { video.webkitSetPresentationMode("inline"); } catch (e) {}
      }
    }

    function togglePip() {
      if (inPip()) exitPip();
      else enterPip();
    }

    function refreshPip() {
      pipBtn.hidden = !pipAvailable();
      syncPipButton();
    }

    function playFrom(index, restart, scroll) {
      if (index < 0 || index >= clips.length) return;
      var clip = clips[index];
      var src = clipSrc(slug, clip.file);
      var same = src === activeSrc;
      current = index;
      activeSrc = src;
      showNow(clip, index);
      highlight(index, scroll);
      publishMetadata(clip);
      claimAudioSession();
      applyRate();
      if (!same) {
        primed = false;
        video.src = src;
      } else if (restart) {
        seekTo(0);
      }
      applyRate();
      var pending = video.play();
      if (pending && typeof pending.catch === "function") pending.catch(function () {});
    }

    playAll.addEventListener("click", function () {
      playFrom(0, true, false);
    });
    pipBtn.addEventListener("click", togglePip);

    video.addEventListener("loadedmetadata", function () {
      primed = false;
      applyRate();
      publishPosition();
      refreshPip();
    });
    video.addEventListener("play", function () {
      applyRate();
      publishState();
    });
    video.addEventListener("playing", function () {
      applyRate();
      publishMetadata(clips[current]);
      bindSession();
      publishState();
      publishPosition();
    });
    video.addEventListener("pause", function () {
      publishState();
      publishPosition();
    });
    video.addEventListener("ended", function () {
      if (current < clips.length - 1) playFrom(current + 1, false, true);
      else {
        publishState();
        publishPosition();
      }
    });
    video.addEventListener("seeked", publishPosition);
    video.addEventListener("durationchange", publishPosition);
    video.addEventListener("ratechange", publishPosition);
    video.addEventListener("timeupdate", function () {
      if (!primed) {
        primed = true;
        applyRate();
      }
      var t = Date.now();
      if (t - lastPos < 500) return;
      lastPos = t;
      publishPosition();
    });
    video.addEventListener("enterpictureinpicture", syncPipButton);
    video.addEventListener("leavepictureinpicture", syncPipButton);
    video.addEventListener("webkitpresentationmodechanged", syncPipButton);

    paintRates();
    bindSession();
    refreshPip();
    applyRate();
    activeSrc = clipSrc(slug, clips[0].file);
    video.src = activeSrc;
    showNow(clips[0], 0);
    publishMetadata(clips[0]);
    applyRate();

    return { rows: rows, highlight: highlight, playFrom: playFrom };
  }

  function enableAutoPip(video) {
    var supported = false;
    try { supported = "autoPictureInPicture" in HTMLVideoElement.prototype; } catch (e) {}
    if (supported) {
      try { video.autoPictureInPicture = true; } catch (e2) {}
    }
    video.setAttribute("autopictureinpicture", "");
  }

  function mountClipList(clips, playlist) {
    root.appendChild(el("h2", "kicker", "clips"));
    var rows = playlist.rows;
    var playFrom = playlist.playFrom;
    var highlight = playlist.highlight;
    clips.forEach(function (clip, index) {
      var n = clip.n || index + 1;
      var figure = el("figure", "clip");
      var btn = el("button", "clip-hit");
      btn.type = "button";
      btn.appendChild(el("span", "n", (n < 10 ? "0" : "") + n));
      btn.appendChild(el("span", "hook", clip.hook || ""));
      var whenBits = [clock(clip.at), clip.len].filter(Boolean).join(" · ");
      if (whenBits) btn.appendChild(el("span", "when", whenBits));
      btn.addEventListener("click", function () {
        playFrom(index, true, false);
      });
      figure.appendChild(btn);
      rows.push(figure);
      root.appendChild(figure);
    });
    highlight(0, false);
  }
})();
