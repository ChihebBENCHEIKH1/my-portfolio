// Shopify Dawn interfaces used by the bundle component, adapted to this demo page.
const routes = { cart_add_url: "demo-cart" };
const PUB_SUB_EVENTS = { cartUpdate: "cart-update" };
const publish = () => {};
const fetchConfig = () => ({ method: "POST" });
const fetchFromPage = window.fetch.bind(window);
let submitted = 0;

window.fetch = (url, config) => {
  if (url !== routes.cart_add_url) return fetchFromPage(url, config);

  submitted += 1;
  const { items } = JSON.parse(config.body);
  return Promise.resolve(Response.json({ items }));
};

const demoCart = document.querySelector("cart-drawer");
demoCart.getSectionsToRender = () => [{ id: "cart-drawer" }];
demoCart.setActiveElement = () => {};
demoCart.renderContents = ({ items }) => {
  const request = submitted === 1 ? "request" : "requests";
  document.getElementById("cart-result").textContent =
    `Demo cart accepted ${items.length} items. ${submitted} cart ${request} submitted.`;
  const payload = document.getElementById("cart-payload");
  payload.textContent = JSON.stringify({ items }, null, 2);
  payload.hidden = false;
};
