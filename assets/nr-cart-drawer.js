/* ============================================================
   nude&rude – KORPA SA DESNE STRANE
   ============================================================
   HTML (kostur) je u snippets/nr-cart-drawer.liquid.
   Ova skripta:
     1. otvara i zatvara korpu (klizi sa desne strane + zatamnjenje)
     2. dodaje proizvode u korpu (NrCart.add)
     3. iscrtava stavke, količine i brisanje
     4. puni traku do besplatne dostave
     5. učitava preporuke ("Upotpuni svoju tanning rutinu")

   Druge skripte koriste:
     window.NrCart.open()
     window.NrCart.add([{ id: 123, quantity: 1 }])
   ============================================================ */

(function () {
  var drawer = document.querySelector('[data-nr-cart-drawer]');

  if (!drawer || window.NrCart) {
    return;
  }

  var data = drawer.dataset;
  var panel = drawer.querySelector('.nr-cd__panel');
  var itemsList = drawer.querySelector('[data-nr-cart-items]');
  var emptyText = drawer.querySelector('[data-nr-cart-empty]');
  var titleEl = drawer.querySelector('[data-nr-cart-title]');
  var totalEl = drawer.querySelector('[data-nr-cart-total]');
  var freeText = drawer.querySelector('[data-nr-cart-free-text]');
  var freeBar = drawer.querySelector('[data-nr-cart-free-bar]');
  var recsBox = drawer.querySelector('[data-nr-cart-recs]');
  var recsList = drawer.querySelector('[data-nr-cart-recs-list]');

  var freeThreshold = parseInt(data.freeThreshold, 10) || 0;
  var lastFocused = null;
  var currentCart = null;


  /* ============================================================
     POMOĆNE FUNKCIJE
     ============================================================ */

  /* Cena po formatu prodavnice (Settings → General → Currency formatting) */
  function formatMoney(cents) {
    function format(value, decimals, thousands, decimal) {
      var parts = (value / 100).toFixed(decimals).split('.');
      var whole = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thousands);

      return parts[1] ? whole + decimal + parts[1] : whole;
    }

    return data.moneyFormat.replace(/\{\{\s*(\w+)\s*\}\}/, function (match, key) {
      switch (key) {
        case 'amount_no_decimals': return format(cents, 0, ',', '.');
        case 'amount_with_comma_separator': return format(cents, 2, '.', ',');
        case 'amount_no_decimals_with_comma_separator': return format(cents, 0, '.', ',');
        case 'amount_with_space_separator': return format(cents, 2, ' ', ',');
        case 'amount_no_decimals_with_space_separator': return format(cents, 0, ' ', ',');
        case 'amount_with_apostrophe_separator': return format(cents, 2, "'", '.');
        default: return format(cents, 2, ',', '.');
      }
    });
  }

  /* Tekst bezbedan za ubacivanje u HTML */
  function escapeHtml(text) {
    var div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML;
  }

  /* Manja slika sa Shopify CDN-a */
  function sizedImage(url, width) {
    if (!url) {
      return '';
    }
    return url + (url.indexOf('?') > -1 ? '&' : '?') + 'width=' + width;
  }

  function postJson(url, body) {
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body)
    }).then(function (response) {
      if (!response.ok) {
        return response.json().then(function (error) {
          throw error;
        });
      }
      return response.json();
    });
  }


  /* ============================================================
     1. OTVARANJE I ZATVARANJE
     ============================================================ */

  function open() {
    lastFocused = document.activeElement;

    drawer.hidden = false;

    /* Sledeći frejm, da bi animacija (klizanje ulevo) krenula */
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        drawer.classList.add('is-open');
        panel.focus();
      });
    });

    document.documentElement.classList.add('nr-cd-lock');
  }

  function close() {
    drawer.classList.remove('is-open');
    document.documentElement.classList.remove('nr-cd-lock');

    setTimeout(function () {
      if (!drawer.classList.contains('is-open')) {
        drawer.hidden = true;
      }
    }, 350);

    if (lastFocused && lastFocused.focus) {
      lastFocused.focus();
    }
  }

  drawer.querySelectorAll('[data-nr-cart-close]').forEach(function (button) {
    button.addEventListener('click', close);
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && drawer.classList.contains('is-open')) {
      close();
    }
  });

  /* Ikonica korpe u headeru otvara korpu umesto stranice /cart */
  document.addEventListener('click', function (event) {
    var cartLink = event.target.closest('#cart-icon-bubble');

    if (cartLink) {
      event.preventDefault();
      refresh().then(open);
    }
  });


  /* ============================================================
     2. CRTANJE KORPE
     ============================================================ */

  function render(cart) {
    currentCart = cart;

    /* Naslov "Korpa (2)" */
    titleEl.textContent = data.title + ' (' + cart.item_count + ')';

    /* Broj na ikonici korpe u headeru */
    document.querySelectorAll('.nr-cart__count').forEach(function (bubble) {
      bubble.textContent = cart.item_count > 99 ? '99+' : cart.item_count;
    });

    /* Stavke */
    itemsList.innerHTML = cart.items.map(function (item) {
      var title = item.product_title;

      if (item.variant_title && !item.product_has_only_default_variant) {
        title += ' - ' + item.variant_title;
      }

      return (
        '<li class="nr-cd__item" data-key="' + escapeHtml(item.key) + '">' +
          '<a href="' + escapeHtml(item.url) + '" class="nr-cd__item-image">' +
            (item.image ? '<img src="' + escapeHtml(sizedImage(item.image, 160)) + '" alt="" loading="lazy" width="73" height="73">' : '') +
          '</a>' +
          '<div class="nr-cd__item-info">' +
            '<a href="' + escapeHtml(item.url) + '" class="nr-cd__item-title">' + escapeHtml(title) + '</a>' +
            '<p class="nr-cd__item-price">' + formatMoney(item.final_line_price) + '</p>' +
            '<div class="nr-cd__qty">' +
              '<button type="button" class="nr-cd__qty-btn" data-nr-cart-qty="-1" aria-label="−">−</button>' +
              '<span class="nr-cd__qty-value">' + item.quantity + '</span>' +
              '<button type="button" class="nr-cd__qty-btn" data-nr-cart-qty="1" aria-label="+">+</button>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="nr-cd__remove" data-nr-cart-remove aria-label="Ukloni">' +
            '<svg width="9" height="9" viewBox="0 0 9 9" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M1 1L8 8M8 1L1 8"/></svg>' +
          '</button>' +
        '</li>'
      );
    }).join('');

    emptyText.hidden = cart.item_count > 0;

    /* Ukupno za plaćanje */
    totalEl.textContent = formatMoney(cart.total_price);

    /* Traka do besplatne dostave */
    if (freeThreshold > 0 && freeText && freeBar) {
      var percent = Math.min(100, (cart.total_price / freeThreshold) * 100);
      freeBar.style.width = percent + '%';

      if (cart.total_price >= freeThreshold) {
        freeText.textContent = data.freeDone;
      } else {
        freeText.textContent = data.freeMissing.replace('[iznos]', formatMoney(freeThreshold - cart.total_price));
      }
    }

    loadRecommendations(cart);
  }

  function refresh() {
    return fetch(data.cartUrl + '.js', { headers: { Accept: 'application/json' } })
      .then(function (response) {
        return response.json();
      })
      .then(function (cart) {
        render(cart);
        return cart;
      });
  }


  /* ============================================================
     3. DODAVANJE, KOLIČINA, BRISANJE
     ============================================================ */

  /* Dodaje proizvode i otvara korpu. items = [{ id: variantId, quantity: 1 }] */
  function add(items) {
    return postJson(data.cartAddUrl + '.js', { items: items })
      .then(refresh)
      .then(function (cart) {
        open();
        return cart;
      });
  }

  function changeQuantity(key, quantity) {
    drawer.classList.add('is-loading');

    return postJson(data.cartChangeUrl + '.js', { id: key, quantity: quantity })
      .then(function (cart) {
        render(cart);
      })
      .finally(function () {
        drawer.classList.remove('is-loading');
      });
  }

  itemsList.addEventListener('click', function (event) {
    var row = event.target.closest('[data-key]');

    if (!row) {
      return;
    }

    var key = row.dataset.key;
    var item = currentCart.items.find(function (i) {
      return i.key === key;
    });

    if (!item) {
      return;
    }

    var qtyButton = event.target.closest('[data-nr-cart-qty]');
    if (qtyButton) {
      changeQuantity(key, Math.max(0, item.quantity + parseInt(qtyButton.dataset.nrCartQty, 10)));
      return;
    }

    if (event.target.closest('[data-nr-cart-remove]')) {
      changeQuantity(key, 0);
    }
  });


  /* ============================================================
     4. PREPORUKE ("Upotpuni svoju tanning rutinu")
     Shopify vraća proizvode koji se često kupuju uz proizvod iz korpe.
     ============================================================ */

  var recsCache = {};

  function fetchRecommendations(productId, intent) {
    var url = data.recsUrl +
      '?product_id=' + productId +
      '&limit=6' +
      '&intent=' + intent +
      '&section_id=nr-cart-recommendations';

    return fetch(url)
      .then(function (response) {
        return response.text();
      })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var script = doc.querySelector('[data-nr-recs]');
        return script ? JSON.parse(script.textContent) : [];
      })
      .catch(function () {
        return [];
      });
  }

  function loadRecommendations(cart) {
    if (!recsBox || !cart.items.length) {
      if (recsBox) recsBox.hidden = true;
      return;
    }

    /* Preporuke za poslednje dodat proizvod */
    var productId = cart.items[0].product_id;
    var inCart = cart.items.map(function (i) {
      return i.product_id;
    });

    var promise = recsCache[productId];

    if (!promise) {
      /* Prvo "complementary" (podešava se u aplikaciji Search & Discovery),
         a ako ih nema, "related" (Shopify ih sam računa) */
      promise = fetchRecommendations(productId, 'complementary').then(function (list) {
        return list.length ? list : fetchRecommendations(productId, 'related');
      });
      recsCache[productId] = promise;
    }

    promise.then(function (list) {
      var count = parseInt(data.recsCount, 10) || 1;

      var products = list.filter(function (p) {
        return p.available && inCart.indexOf(p.id) === -1;
      }).slice(0, count);

      if (!products.length) {
        recsBox.hidden = true;
        return;
      }

      recsList.innerHTML = products.map(function (p) {
        return (
          '<li class="nr-cd__rec">' +
            '<a href="' + escapeHtml(p.url) + '" class="nr-cd__rec-image">' +
              (p.image ? '<img src="' + escapeHtml(p.image) + '" alt="" loading="lazy" width="64" height="64">' : '') +
            '</a>' +
            '<div class="nr-cd__rec-info">' +
              '<a href="' + escapeHtml(p.url) + '" class="nr-cd__rec-title">' + escapeHtml(p.title) + '</a>' +
              (p.subtitle ? '<p class="nr-cd__rec-subtitle">' + escapeHtml(p.subtitle) + '</p>' : '') +
            '</div>' +
            '<button type="button" class="nr-cd__rec-add" data-nr-cart-rec-add="' + p.variant_id + '">' +
              escapeHtml(data.recsButton) + ' — ' + formatMoney(p.price) +
            '</button>' +
          '</li>'
        );
      }).join('');

      recsBox.hidden = false;
    });
  }

  if (recsList) {
    recsList.addEventListener('click', function (event) {
      var button = event.target.closest('[data-nr-cart-rec-add]');

      if (!button) {
        return;
      }

      button.disabled = true;
      add([{ id: Number(button.dataset.nrCartRecAdd), quantity: 1 }]).catch(function () {
        button.disabled = false;
      });
    });
  }


  /* ============================================================
     5. DOSTUPNO DRUGIM SKRIPTAMA
     ============================================================ */

  window.NrCart = {
    open: function () {
      return refresh().then(open);
    },
    close: close,
    add: add,
    refresh: refresh
  };
})();
