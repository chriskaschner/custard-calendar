var CustardUpdates = (function () {
  'use strict';

  var _storeSlug = null;
  var _storeName = null;
  var _stores = [];
  // Set when a Subscribe button elsewhere sent the visitor here for a store that
  // isn't their main one. Its calendar is built without touching saved stores,
  // and lives in the address (?store=&backups=) so a reload keeps it.
  var _linkedStore = null;
  var _linkedBackups = [];
  // Gille's publishes its flavors as a picture, so its feed is always empty.
  var NO_FLAVORS = 'gilles';

  function init() {
    // Read store from planner-shared.js
    if (typeof CustardPlanner !== 'undefined' && CustardPlanner.getPrimaryStoreSlug) {
      _storeSlug = CustardPlanner.getPrimaryStoreSlug();
    }
    if (_storeSlug) {
      _storeName = _storeSlug.replace(/-/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    }

    setupCalendarSection();
    setupAlertForm();
    setupStoreDisplay();
  }

  function setupStoreDisplay() {
    // Show auto-filled store name in calendar and alerts sections
    var storeDisplayEls = document.querySelectorAll('.store-auto-fill');
    for (var i = 0; i < storeDisplayEls.length; i++) {
      storeDisplayEls[i].textContent = _storeName || 'your store';
    }
    // Set hidden slug input
    var slugInput = document.getElementById('alert-store-slug');
    if (slugInput && _storeSlug) slugInput.value = _storeSlug;
  }

  // -------------------------------------------------------------------------
  // Calendar
  // -------------------------------------------------------------------------

  function findStore(slug) {
    return _stores.filter(function (store) { return store.slug === slug; })[0] || null;
  }

  // One unknown slug makes the Worker reject the whole feed, so saved stores
  // that have left the manifest are ignored once the manifest has loaded.
  function isUsable(slug) {
    return _stores.length === 0 || findStore(slug) !== null;
  }

  function getLinked() {
    return _linkedStore && _linkedStore !== _storeSlug && isUsable(_linkedStore) ? _linkedStore : null;
  }

  function getMain() {
    if (getLinked()) return getLinked();
    return _storeSlug && isUsable(_storeSlug) ? _storeSlug : null;
  }

  function storeLabel(slug) {
    var store = findStore(slug);
    // Other brands need their name: a street and city alone reads as a Culver's.
    if (store && store.brand && store.brand !== 'culvers') return store.name;
    if (store) return CustardPlanner.getDisplayName(store, _stores);
    return slug.replace(/-/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  function getBackups() {
    var main = getMain();
    return (getLinked() ? _linkedBackups : CustardPlanner.getBackupStoreSlugs()).filter(function (slug, i, all) {
      return slug !== main && slug !== NO_FLAVORS && all.indexOf(slug) === i && isUsable(slug);
    }).slice(0, CustardPlanner.MAX_BACKUP_STORES);
  }

  function saveBackups(slugs) {
    if (getLinked()) setLinked(_linkedStore, slugs);
    else CustardPlanner.setBackupStoreSlugs(slugs);
    renderCalendar();
  }

  function setLinked(slug, backups) {
    _linkedStore = slug;
    _linkedBackups = backups || [];
    var query = '';
    if (getLinked()) {
      query = '?store=' + encodeURIComponent(slug);
      if (_linkedBackups.length > 0) query += '&backups=' + _linkedBackups.map(encodeURIComponent).join(',');
    }
    history.replaceState(null, '', window.location.pathname + query + window.location.hash);
  }

  function readLinked() {
    var params = new URLSearchParams(window.location.search);
    _linkedStore = params.get('store');
    _linkedBackups = (params.get('backups') || '').split(',').filter(Boolean);
  }

  function storeBadge(slug, isMain) {
    var badge = document.createElement('span');
    badge.className = 'badge';
    var label = storeLabel(slug);
    badge.appendChild(document.createTextNode(isMain ? label + ' (main)' : label));
    if (!isMain) {
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '\u00d7';
      remove.setAttribute('aria-label', 'Remove ' + label);
      remove.addEventListener('click', function () {
        saveBackups(getBackups().filter(function (s) { return s !== slug; }));
      });
      badge.appendChild(remove);
    }
    return badge;
  }

  function renderCalendar() {
    var list = document.getElementById('cal-stores');
    if (!list) return;
    var main = getMain();
    var noFlavors = main === NO_FLAVORS;
    var backups = main && !noFlavors ? getBackups() : [];

    list.textContent = '';
    if (main) list.appendChild(storeBadge(main, true));
    backups.forEach(function (slug) { list.appendChild(storeBadge(slug, false)); });

    var addBtn = document.getElementById('cal-add-store');
    addBtn.textContent = noFlavors ? 'Pick another store' : main ? 'Add another store' : 'Pick your store';
    addBtn.className = main && !noFlavors ? 'btn-text' : 'btn-primary';
    addBtn.hidden = backups.length >= CustardPlanner.MAX_BACKUP_STORES;

    document.getElementById('cal-no-flavors').hidden = !noFlavors;
    document.getElementById('cal-links').hidden = !main || noFlavors;
    if (!main || noFlavors) return;

    var feed = CustardPlanner.calendarIcsUrl(CustardPlanner.WORKER_BASE, main, backups);
    var links = CustardPlanner.calendarSubscribeLinks(feed);
    document.getElementById('cal-apple').href = links.webcal;
    document.getElementById('cal-google').href = links.google;
    document.getElementById('cal-url').value = feed;
  }

  function openCalendarPicker() {
    var main = getMain();
    if (!main) {
      // First pick becomes the main store; sharednav:storechange re-renders.
      SharedNav.showStorePicker();
      return;
    }
    if (main === NO_FLAVORS) {
      // Only this calendar changes; the visitor's saved store stays as it is.
      SharedNav.showStorePicker({
        title: 'Pick another store',
        exclude: [NO_FLAVORS],
        onSelect: function (slug) {
          setLinked(slug);
          renderCalendar();
        }
      });
      return;
    }
    SharedNav.showStorePicker({
      title: 'Add another store',
      exclude: [main, NO_FLAVORS].concat(getBackups()),
      onSelect: function (slug) { saveBackups(getBackups().concat(slug)); }
    });
  }

  function copyFeedUrl() {
    var input = document.getElementById('cal-url');
    var btn = document.getElementById('cal-copy');
    function done(message) {
      btn.textContent = message;
      setTimeout(function () { btn.textContent = 'Copy link'; }, 2000);
    }
    function fallback() {
      input.select();
      done(document.execCommand('copy') ? 'Copied' : 'Press copy');
    }
    if (!navigator.clipboard) { fallback(); return; }
    navigator.clipboard.writeText(input.value).then(function () { done('Copied'); }, fallback);
  }

  function setupCalendarSection() {
    var addBtn = document.getElementById('cal-add-store');
    if (!addBtn) return;
    // Wait for the list: until it loads, a closed main store still looks valid.
    addBtn.addEventListener('click', function () { SharedNav.manifestPromise.then(openCalendarPicker); });
    document.getElementById('cal-copy').addEventListener('click', copyFeedUrl);
    readLinked();
    renderCalendar();
    SharedNav.manifestPromise.then(function (stores) {
      _stores = stores || [];
      renderCalendar();
    });
  }

  function setupAlertForm() {
    var form = document.getElementById('alert-form');
    if (!form) return;

    // Chip toggle behavior
    var chips = form.querySelectorAll('.alert-chip');
    for (var i = 0; i < chips.length; i++) {
      chips[i].addEventListener('click', function () {
        this.classList.toggle('selected');
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      submitAlertForm(form);
    });
  }

  function submitAlertForm(form) {
    var email = form.querySelector('input[type="email"]').value;
    var slug = _storeSlug;
    var selectedChips = form.querySelectorAll('.alert-chip.selected');
    var favorites = [];
    for (var i = 0; i < selectedChips.length; i++) {
      favorites.push(selectedChips[i].textContent.trim());
    }

    var statusEl = document.getElementById('alert-status');
    var workerBase = (typeof WORKER_BASE !== 'undefined') ? WORKER_BASE : 'https://custard.chriskaschner.com';

    fetch(workerBase + '/api/v1/alerts/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email,
        slug: slug,
        favorites: favorites,
        frequency: 'daily'
      })
    }).then(function (resp) {
      if (resp.ok) {
        if (statusEl) statusEl.textContent = 'You are signed up! Check your email to confirm.';
        if (statusEl) {
          statusEl.classList.remove('text-success', 'text-danger');
          statusEl.classList.add('text-success');
        }
      } else {
        return resp.json().then(function (data) {
          if (statusEl) statusEl.textContent = data.error || 'Something went wrong. Try again.';
          if (statusEl) {
            statusEl.classList.remove('text-success', 'text-danger');
            statusEl.classList.add('text-danger');
          }
        });
      }
    }).catch(function () {
      if (statusEl) statusEl.textContent = 'Network error. Check your connection and try again.';
      if (statusEl) {
        statusEl.classList.remove('text-success', 'text-danger');
        statusEl.classList.add('text-danger');
      }
    });
  }

  // Listen for store changes from SharedNav
  document.addEventListener('sharednav:storechange', function (e) {
    if (typeof CustardPlanner !== 'undefined' && CustardPlanner.getPrimaryStoreSlug) {
      _storeSlug = CustardPlanner.getPrimaryStoreSlug();
      _storeName = _storeSlug ? _storeSlug.replace(/-/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); }) : null;
    }
    // SharedNav also fires this on page load; only a real pick replaces the store
    // from the address. If the browser refused to save it, keep it for this page.
    if (e.detail.picked) {
      // Making the linked store your own keeps the backups added to it.
      var backups = e.detail.slug === _linkedStore ? _linkedBackups : [];
      if (backups.length > 0 && CustardPlanner.getBackupStoreSlugs().length === 0) {
        CustardPlanner.setBackupStoreSlugs(backups);
      }
      setLinked(e.detail.slug, backups);
    }
    setupStoreDisplay();
    renderCalendar();
  });

  document.addEventListener('DOMContentLoaded', init);

  return { init: init };
})();
