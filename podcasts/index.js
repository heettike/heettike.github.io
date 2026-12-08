(function () {
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function formatAired(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!m) return iso || "";
    var month = MONTHS[Number(m[2]) - 1];
    if (!month) return iso;
    return Number(m[3]) + " " + month + ", " + m[1];
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function fail(list, message) {
    list.textContent = "";
    list.appendChild(el("p", "status", message));
  }

  var list = document.getElementById("list");

  fetch("/podcasts/catalog.json")
    .then(function (res) {
      if (!res.ok) throw new Error("catalog");
      return res.json();
    })
    .then(function (slugs) {
      if (!slugs || !slugs.length) {
        fail(list, "no episodes yet.");
        return;
      }
      return Promise.all(slugs.map(function (slug) {
        return fetch("/podcasts/episodes/" + encodeURIComponent(slug) + ".json")
          .then(function (res) {
            if (!res.ok) throw new Error(slug);
            return res.json();
          })
          .then(function (episode) {
            episode._slug = slug;
            return episode;
          })
          .catch(function () {
            return { _slug: slug, _missing: true, title: slug, clips: [] };
          });
      })).then(render);
    })
    .catch(function () {
      fail(list, "couldn’t load episodes.");
    });

  function render(episodes) {
    list.textContent = "";
    episodes.forEach(function (episode) {
      var slug = episode._slug || episode.slug;
      var item = el("article", "ep");
      var link = el("a", "ep-main");
      link.href = "/podcasts/" + encodeURIComponent(slug) + "/";

      var who = [episode.show, episode.guest].filter(Boolean).join(" · ");
      if (who) link.appendChild(el("div", "show", who));

      link.appendChild(el("div", "name", episode._missing ? "couldn’t load this episode" : (episode.title || slug)));

      var clips = episode.clips ? episode.clips.length : 0;
      var meta = formatAired(episode.aired);
      var count = clips + (clips === 1 ? " clip" : " clips");
      link.appendChild(el("div", "meta", [meta, count].filter(Boolean).join(" · ")));

      if (episode.summary) {
        var blurb = el("span", "blurb", episode.summary);
        blurb.title = episode.summary;
        link.appendChild(blurb);
      }

      item.appendChild(link);

      if (episode.source_url) {
        var source = el("a", "source", (episode.show || "show") + " · original episode ↗");
        source.href = episode.source_url;
        source.target = "_blank";
        source.rel = "noopener";
        item.appendChild(source);
      }

      list.appendChild(item);
    });
  }
})();
