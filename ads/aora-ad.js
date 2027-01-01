/* AORA ad placement policy.
   1. Multiple ads allowed per page.
   2. Each creative is chosen at random from the five Academy ads.
   3. Every ad opens only https://www.australianoffroadacademy.com.au/
   4. Ads sit in the content flow. They scroll with the page, are never fixed or sticky, and must not overlay text.
   5. They must not occupy the first screen.
   6. They do not print.
   7. Do not stamp ads onto PDF fact sheets. */
(function () {
  var SITE = "https://www.australianoffroadacademy.com.au/";
  var BASE = "https://apps.australianoffroadacademy.com.au/ads/";
  var ADS = [
    ["dingo.jpg", "Learn it with me. Then go."],
    ["bush.jpg", "Learn how to cross a creek."],
    ["beach.jpg", "Learn how to drive on sand."],
    ["sxs.jpg", "Meet your team’s WHS requirements."],
    ["corp.jpg", "Train the crew before they go."],
  ];

  function placeAds(count) {
    if (!document.body) return;
    if (document.querySelector("[data-aora-ad]")) return; // already placed this load

    var style = document.createElement("style");
    style.setAttribute("data-aora-ad-style", "");
    style.textContent =
      "[data-aora-ad]{box-sizing:border-box;display:block;width:min(26rem,calc(100% - 2rem));margin:2.5rem auto;position:static !important;clear:both;}" +
      "[data-aora-ad] a{display:block;color:inherit;text-decoration:none;}" +
      "[data-aora-ad] img{display:block;width:100%;height:auto;}" +
      "[data-aora-ad] p{margin:0 0 0.4rem;font:600 0.72rem/1.2 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;letter-spacing:0.08em;text-transform:uppercase;color:#5c564e;}" +
      "@media print{[data-aora-ad]{display:none !important;}}";
    document.head.appendChild(style);

    var target = document.querySelector("main") || document.body;
    for (var i = 0; i < count; i++) {
      var pick = ADS[Math.floor(Math.random() * ADS.length)];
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

      target.appendChild(wrap);
    }
  }

  // Default: place two ads if none exist yet
  function init() {
    placeAds(2);
  }

  if (document.readyState === "complete") init();
  else window.addEventListener("load", init);
})();
