/* AORA ad placement policy. Do not weaken this file.
   1. One ad per page. A second copy of this script does nothing.
   2. The creative is chosen at random from the five Academy ads, once per page load.
   3. Every ad opens only https://www.australianoffroadacademy.com.au/
   4. The ad sits in the page and scrolls with it. It is never fixed or sticky.
   5. It must not occupy the first screen. If it would, it is pushed below that screen.
   6. It does not print.
   7. Do not stamp ads onto PDF fact sheets. */
(function () {
  if (window.__AORA_AD__) return;
  window.__AORA_AD__ = true;

  var SITE = "https://www.australianoffroadacademy.com.au/";
  var BASE = "https://aora73.github.io/aora-shelf/ads/";
  var ADS = [
    ["dingo.jpg", "Learn it with me. Then go."],
    ["bush.jpg", "Learn how to cross a creek."],
    ["beach.jpg", "Learn how to drive on sand."],
    ["sxs.jpg", "Meet your team’s WHS requirements."],
    ["corp.jpg", "Train the crew before they go."],
  ];
  var pick = ADS[Math.floor(Math.random() * ADS.length)];

  function place() {
    if (document.querySelector("[data-aora-ad]")) return;
    if (!document.body) return;

    var style = document.createElement("style");
    style.setAttribute("data-aora-ad-style", "");
    style.textContent =
      "[data-aora-ad]{box-sizing:border-box;display:block;width:min(26rem,calc(100% - 2rem));margin:2.5rem auto;position:static !important;clear:both;}" +
      "[data-aora-ad] a{display:block;color:inherit;text-decoration:none;}" +
      "[data-aora-ad] img{display:block;width:100%;height:auto;}" +
      "[data-aora-ad] p{margin:0 0 0.4rem;font:600 0.72rem/1.2 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;letter-spacing:0.08em;text-transform:uppercase;color:#5c564e;}" +
      "@media print{[data-aora-ad],[data-aora-ad-spacer]{display:none !important;}}";
    document.head.appendChild(style);

    var wrap = document.createElement("aside");
    wrap.setAttribute("data-aora-ad", "");
    wrap.setAttribute("aria-label", "Advertisement");

    var label = document.createElement("p");
    label.textContent = "Advertisement";

    var link = document.createElement("a");
    link.href = SITE;
    link.target = "_blank";
    link.rel = "noopener noreferrer";

    var img = document.createElement("img");
    img.src = BASE + pick[0];
    img.alt = pick[1] + " Australian Offroad Academy.";
    img.width = 720;
    img.height = 900;
    link.appendChild(img);
    wrap.appendChild(label);
    wrap.appendChild(link);

    var spacer = document.createElement("div");
    spacer.setAttribute("data-aora-ad-spacer", "");
    spacer.setAttribute("aria-hidden", "true");
    document.body.appendChild(spacer);
    document.body.appendChild(wrap);

    function settle() {
      spacer.style.height = "0px";
      var view = window.innerHeight || document.documentElement.clientHeight || 700;
      var top = wrap.getBoundingClientRect().top + window.pageYOffset;
      if (top < view + 24) spacer.style.height = Math.ceil(view + 24 - top) + "px";
    }

    settle();
    window.addEventListener("resize", settle);

    var obs = new MutationObserver(function () {
      if (!document.body.contains(wrap)) {
        document.body.appendChild(spacer);
        document.body.appendChild(wrap);
      }
    });
    obs.observe(document.body, { childList: true });
  }

  if (document.readyState === "complete") place();
  else window.addEventListener("load", place);
})();
