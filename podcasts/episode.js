(function () {
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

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

    if (episode.clips && episode.clips.length) {
      root.appendChild(el("h2", "kicker", "clips"));
      episode.clips.forEach(function (clip, index) {
        var n = clip.n || index + 1;
        var figure = el("figure", "clip");
        var cap = el("figcaption");
        cap.appendChild(el("span", "n", (n < 10 ? "0" : "") + n));
        cap.appendChild(el("span", "hook", clip.hook || ""));
        var whenBits = [clock(clip.at), clip.len].filter(Boolean).join(" · ");
        if (whenBits) cap.appendChild(el("span", "when", whenBits));
        figure.appendChild(cap);

        var video = document.createElement("video");
        video.controls = true;
        video.preload = "metadata";
        video.playsInline = true;
        video.setAttribute("playsinline", "");
        video.setAttribute("webkit-playsinline", "");
        if (clip.hook) video.setAttribute("aria-label", clip.hook);
        var source = document.createElement("source");
        source.src = clipSrc(slug, clip.file);
        source.type = "video/mp4";
        video.appendChild(source);
        figure.appendChild(video);
        root.appendChild(figure);
      });
    }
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
})();
