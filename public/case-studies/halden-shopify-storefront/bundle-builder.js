/**
 * Bundle builder.
 *
 * Adds every ticked product to the cart in a *single* POST to /cart/add.js
 * using the `items` array, rather than firing one request per product. That
 * keeps the cart consistent (no half-added bundles if a request fails midway)
 * and asks Shopify to re-render the cart drawer in the same round trip.
 *
 * Note on money: Shopify exposes prices in the currency subunit (cents) for
 * every currency, including zero-decimal ones like JPY, so the divisor is
 * always 100. Intl.NumberFormat then applies the right number of decimal
 * places for display, which keeps the running total correct in every market.
 */
if (!customElements.get('bundle-builder')) {
  customElements.define(
    'bundle-builder',
    class BundleBuilder extends HTMLElement {
      constructor() {
        super();

        this.totalElement = this.querySelector('[data-bundle-total]');
        this.submitButton = this.querySelector('[data-bundle-submit]');
        this.errorElement = this.querySelector('[data-bundle-error]');
        this.spinner = this.querySelector('.loading__spinner');
      }

      connectedCallback() {
        this.cart = document.querySelector('cart-notification') || document.querySelector('cart-drawer');

        this.formatter = new Intl.NumberFormat(this.dataset.locale || undefined, {
          style: 'currency',
          currency: this.dataset.currency || 'USD',
        });

        this.addEventListener('change', this.onChange.bind(this));
        this.submitButton?.addEventListener('click', this.onSubmit.bind(this));

        this.updateTotal();
      }

      get items() {
        return Array.from(this.querySelectorAll('[data-bundle-item]'));
      }

      /** Ticked items, plus any the merchant locked into the bundle. */
      get selectedItems() {
        return this.items.filter((item) => item.checked || item.dataset.locked === 'true');
      }

      onChange(event) {
        const select = event.target.closest('[data-bundle-variant-select]');

        if (select) {
          const option = select.options[select.selectedIndex];
          const row = select.closest('.custom-bundle__item');
          const checkbox = row?.querySelector('[data-bundle-item]');
          const priceElement = row?.querySelector('[data-bundle-item-price]');

          if (checkbox) {
            checkbox.dataset.variantId = option.value;
            checkbox.dataset.price = option.dataset.price;
          }

          if (priceElement) {
            priceElement.textContent = this.formatMoney(parseInt(option.dataset.price, 10));
          }
        }

        this.updateTotal();
      }

      formatMoney(cents) {
        if (Number.isNaN(cents)) return '';
        return this.formatter.format(cents / 100);
      }

      updateTotal() {
        const total = this.selectedItems.reduce((sum, item) => sum + (parseInt(item.dataset.price, 10) || 0), 0);

        if (this.totalElement) {
          this.totalElement.textContent = this.formatMoney(total);
        }

        if (this.submitButton) {
          this.submitButton.disabled = this.selectedItems.length === 0;
        }
      }

      onSubmit() {
        const selected = this.selectedItems;
        if (selected.length === 0) return;

        this.setError();
        this.submitButton.setAttribute('aria-disabled', 'true');
        this.submitButton.classList.add('loading');
        this.spinner?.classList.remove('hidden');

        const payload = {
          items: selected.map((item) => ({
            id: parseInt(item.dataset.variantId, 10),
            quantity: 1,
          })),
        };

        if (this.cart) {
          payload.sections = this.cart.getSectionsToRender().map((section) => section.id);
          payload.sections_url = window.location.pathname;
          this.cart.setActiveElement(document.activeElement);
        }

        const config = fetchConfig('javascript');
        config.body = JSON.stringify(payload);

        fetch(`${routes.cart_add_url}`, config)
          .then((response) => response.json())
          .then((response) => {
            if (response.status) {
              this.setError(response.description || response.message);
              return;
            }

            if (!this.cart) {
              window.location = window.routes.cart_url;
              return;
            }

            publish(PUB_SUB_EVENTS.cartUpdate, {
              source: 'bundle-builder',
              cartData: response,
            });

            this.cart.renderContents(response);
          })
          .catch(() => {
            this.setError(window.cartStrings?.error || 'Something went wrong. Please try again.');
          })
          .finally(() => {
            this.submitButton.classList.remove('loading');
            this.submitButton.removeAttribute('aria-disabled');
            this.spinner?.classList.add('hidden');
          });
      }

      setError(message = null) {
        if (!this.errorElement) return;

        if (message === null) {
          this.errorElement.classList.add('visually-hidden');
          this.errorElement.textContent = '';
          return;
        }

        this.errorElement.classList.remove('visually-hidden');
        this.errorElement.textContent = message;
      }
    }
  );
}
