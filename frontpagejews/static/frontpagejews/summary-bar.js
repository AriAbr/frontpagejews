// The bar that takes the masthead's place once it scrolls away: the site's
// name, kept in view above the chart and in screenshots of it. The chart's
// sentence says what it's compared to.

// Shows the bar once the masthead's name has scrolled out of the window. Not
// before, since until then they say the same. The bar is taller than the
// masthead's padding, so at the top of the page it would sit over the name.
export function setUpSummaryBar() {
  const bar = document.getElementById("summary-bar");
  const masthead = document.querySelector(".masthead h1");
  const mastheadObserver = new IntersectionObserver(([entry]) => {
    bar.classList.toggle("shown", !entry.isIntersecting);
  });
  mastheadObserver.observe(masthead);

  // For the CSS, so a jump to a heading stops below the bar, not behind it.
  // Again whenever the bar changes size, as when the font loads.
  const setHeight = () => {
    document.documentElement.style.setProperty("--summary-bar-height", `${bar.offsetHeight}px`);
  };
  new ResizeObserver(setHeight).observe(bar);
}
