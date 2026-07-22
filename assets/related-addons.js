/**
 * Related Add-ons widget behavior
 * - Updates a live subtotal as checkboxes are toggled
 * - On main product form submit, adds the main product + any checked
 *   add-ons to the cart together via the AJAX Cart API, each as its
 *   own separate line item.
 *
 * Include after related-addons.liquid renders, e.g. at the bottom of
 * your product template or in theme.js:
 *   {{ 'related-addons.js' | asset_url | script_tag }}
 */

(function () {
  'use strict';

  function formatMoney(cents) {
    // Basic fallback formatter. If your theme exposes Shopify.formatMoney
    // and window.theme.moneyFormat, prefer that instead for locale/currency
    // correctness, e.g.: return Shopify.formatMoney(cents, theme.moneyFormat);
    return '$' + (cents / 100).toFixed(2);
  }

  function initWidget(widget) {
    const checkboxes = widget.querySelectorAll('.related-addons__checkbox');
    const subtotalEl = widget.querySelector('[data-related-addons-subtotal]');
    const subtotalAmountEl = widget.querySelector('[data-related-addons-subtotal-amount]');

    function updateSubtotal() {
      let total = 0;
      let anyChecked = false;

      checkboxes.forEach(function (cb) {
        if (cb.checked) {
          anyChecked = true;
          total += parseInt(cb.dataset.variantPrice, 10) || 0;
        }
      });

      if (subtotalEl && subtotalAmountEl) {
        subtotalEl.hidden = !anyChecked;
        subtotalAmountEl.textContent = formatMoney(total);
      }
    }

    checkboxes.forEach(function (cb) {
      cb.addEventListener('change', updateSubtotal);
    });

    updateSubtotal();
  }

  function getCheckedItems(widget) {
    const items = [];
    widget.querySelectorAll('.related-addons__checkbox:checked').forEach(function (cb) {
      items.push({ id: parseInt(cb.dataset.variantId, 10), quantity: 1 });
    });
    return items;
  }

  async function handleFormSubmit(event) {
    const form = event.currentTarget;
    const widget = document.querySelector('[data-related-addons]');
    if (!widget) return; // no widget on this page, let default behavior run

    const addOnItems = getCheckedItems(widget);
    if (addOnItems.length === 0) return; // nothing selected, let default behavior run

    event.preventDefault();

    const idInput = form.querySelector('[name="id"]');
    if (!idInput) return;

    const items = [{ id: parseInt(idInput.value, 10), quantity: 1 }].concat(addOnItems);

    const submitButton = form.querySelector('[type="submit"]');
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.dataset.originalText = submitButton.textContent;
      submitButton.textContent = 'Adding...';
    }

    try {
      const response = await fetch('/cart/add.js', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: items }),
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.description || 'Could not add items to cart');
      }

      // Adjust this to match how your theme opens/refreshes the cart,
      // e.g. dispatch a custom event for a cart drawer instead of redirecting.
      window.location.href = '/cart';
    } catch (error) {
      console.error('Related add-ons: add to cart failed', error);
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = submitButton.dataset.originalText;
      }
      alert('Sorry, something went wrong adding your add-ons to the cart. Please try again.');
    }
  }

  async function captureSubmit(event) {
    const widget = document.querySelector('[data-related-addons]');
    if (!widget) return;

    const addOnItems = getCheckedItems(widget);
    if (addOnItems.length === 0) return; // nothing selected — let the theme's own handler run normally

    // Block every other submit listener on this form (including the theme's
    // built-in AJAX-add handler) so only our combined add-to-cart call runs.
    event.stopImmediatePropagation();
    await handleFormSubmit(event);
  }

  document.addEventListener('DOMContentLoaded', function () {
    const widget = document.querySelector('[data-related-addons]');
    if (widget) initWidget(widget);

    const productForm = document.querySelector('form[action*="/cart/add"]');
    if (productForm) {
      // `true` = capture phase, so this runs before the theme's own
      // submit listener(s) attached on the form itself.
      productForm.addEventListener('submit', captureSubmit, true);
    }
  });
})();