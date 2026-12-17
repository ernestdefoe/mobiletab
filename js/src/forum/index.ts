import m from 'mithril';
import app from 'flarum/forum/app';
import { extend } from 'flarum/common/extend';
import SessionDropdown from 'flarum/forum/components/SessionDropdown';
import { TabConfig, defaultTabs, tabName } from '../common/tabs';

export { default as extend } from './extend';

// Extension ID — must match nameToId('ernestdefoe/mobile-tab').
const EXTENSION_ID = 'ernestdefoe-mobile-tab';
const MOUNT_ID = 'ernestdefoe-mobile-tab-mount';

function isRoute(name: string): boolean {
  return app.current?.data?.routeName === name;
}

/** Admin-configured tabs (serialized from settings), falling back to the default bar. */
function configuredTabs(): TabConfig[] {
  const cfg = app.forum.attribute('mobileTab');
  return Array.isArray(cfg) && cfg.length ? (cfg as TabConfig[]) : defaultTabs();
}

function visibleTo(tab: TabConfig, loggedIn: boolean): boolean {
  const v = tab.visibility || 'all';
  if (v === 'in') return loggedIn;
  if (v === 'out') return !loggedIn;
  return true;
}

function iconNode(tab: TabConfig, fallback: string) {
  return m('i', { className: tab.icon || fallback });
}
function labelNode(tab: TabConfig, fallback = '') {
  const text = tab.label ?? fallback;
  return text ? m('span.MobileTab-tab-label', text) : null;
}
function routeTab(href: string, routeName: string, tab: TabConfig, fallbackIcon: string) {
  return m('a.MobileTab-tab', { href, class: isRoute(routeName) ? 'active' : '' }, [
    m('span.MobileTab-tab-icon', iconNode(tab, fallbackIcon)),
    labelNode(tab),
  ]);
}

function renderTab(tab: TabConfig) {
  const user = app.session.user;

  switch (tab.type) {
    case 'home':
      return routeTab(app.route('index'), 'index', tab, 'far fa-comments');

    case 'tags':
      return 'tags' in app.routes ? routeTab(app.route('tags'), 'tags', tab, 'fas fa-tag') : null;

    case 'notifications': {
      if (!user) return null;
      const unread = user.unreadNotificationCount() || 0;
      return m('a.MobileTab-tab', { href: app.route('notifications'), class: isRoute('notifications') ? 'active' : '' }, [
        m('span.MobileTab-tab-icon', [iconNode(tab, 'fas fa-bell'), unread > 0 ? m('span.MobileTab-tab-badge', unread > 99 ? '99+' : unread) : null]),
        labelNode(tab),
      ]);
    }

    case 'profile': {
      if (!user) return null;
      // The label sits under the avatar as the toggle's ::after, read from an attribute: the
      // tab's own label or the translated default, with {username} for the member's name.
      const label = (tab.label?.trim() || tabName('profile')).replace('{username}', user.displayName());
      const stamp = (vnode: any) => vnode.dom.querySelector('.Dropdown-toggle')?.setAttribute('data-mobiletab-label', label);
      return m('div.MobileTab-tab.MobileTab-tab--session', { oncreate: stamp, onupdate: stamp }, m(SessionDropdown));
    }

    case 'login':
      return user
        ? null
        : m('button.MobileTab-tab', { onclick: () => app.modal.show(() => import('flarum/forum/components/LogInModal')) }, [
            m('span.MobileTab-tab-icon', iconNode(tab, 'fas fa-sign-in-alt')),
            labelNode(tab, tabName('login')),
          ]);

    case 'search':
      return m(
        'button.MobileTab-tab',
        {
          onclick: () => (document.querySelector('.Search input, #header-search input') as HTMLElement | null)?.focus(),
        },
        [m('span.MobileTab-tab-icon', iconNode(tab, 'fas fa-search')), labelNode(tab, tabName('search'))]
      );

    case 'new-discussion': {
      if (!user || !app.forum.attribute('canStartDiscussion')) return null;
      const onclick = () => app.composer.load(() => import('flarum/forum/components/DiscussionComposer'), { user }).then(() => app.composer.show());
      return tab.raised
        ? m('button.MobileTab-bar-plus', { onclick }, iconNode(tab, 'fas fa-plus'))
        : m('button.MobileTab-tab', { onclick }, [m('span.MobileTab-tab-icon', iconNode(tab, 'fas fa-plus')), labelNode(tab, tabName('new'))]);
    }

    case 'logo':
    case 'favicon': {
      const logo = app.forum.attribute('logoUrl');
      const fav = app.forum.attribute('faviconUrl');
      const src = tab.type === 'logo' ? logo || fav : fav || logo;
      const img = src ? m('img.MobileTab-tab-logo', { src, alt: '' }) : iconNode(tab, 'fas fa-home');
      if (tab.raised) {
        return m('a.MobileTab-bar-plus.MobileTab-bar-plus--logo', { href: app.route('index') }, img);
      }
      return m('a.MobileTab-tab', { href: app.route('index'), class: isRoute('index') ? 'active' : '' }, [
        m('span.MobileTab-tab-icon', img),
        labelNode(tab),
      ]);
    }

    case 'link': {
      if (!tab.url) return null;
      const external = /^(https?:|mailto:)/i.test(tab.url);
      const attrs = external ? { href: tab.url, target: '_blank', rel: 'noopener' } : { href: tab.url };
      return tab.raised
        ? m('a.MobileTab-bar-plus', attrs, iconNode(tab, 'fas fa-link'))
        : m('a.MobileTab-tab', attrs, [m('span.MobileTab-tab-icon', iconNode(tab, 'fas fa-link')), labelNode(tab)]);
    }

    default:
      return null;
  }
}

const BottomBar = {
  view() {
    const loggedIn = !!app.session.user;
    const nodes = configuredTabs()
      .filter((t) => visibleTo(t, loggedIn))
      .map((t) => renderTab(t))
      .filter(Boolean);
    return m('div.MobileTab-bar', nodes);
  },
};

/** A field a member types into: what a message box is built around, and what raises the keyboard. */
const FIELD =
  'textarea, [contenteditable]:not([contenteditable="false"]), input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="url"], input[type="tel"], input[type="password"], input[type="number"]';

/**
 * Step the bar aside for a message box (MissGamerz, ernestdefoe.online d/333).
 *
 * A chat or message box another extension fixes to the bottom of the screen sits under the bar,
 * where it can't be tapped. Found by looking at what is under the bar, never by naming extensions,
 * so any forum's chat works: a fixed or sticky box with a text field under the bar steps it aside
 * for as long as that box is there. The bar also steps aside while the keyboard is up for a field.
 * Core's composer is left out: Mobile Tab already lifts it (overrides.less).
 *
 * Only a box under the bar while it is showing counts, looked for once the bar has been back for
 * 400 ms: boxes that sit above the bar (Parley's) move down while it is away and back up when it
 * returns, and must not be taken for one it covers.
 *
 * The forum can lift such a box above the bar instead (setting "pinned_box": lift), for a chat
 * dock on every page that would otherwise cost members the bar for good: its bottom is set to
 * `--mobile-tab-height`, and its own inline value is put back once it is gone or hidden.
 *
 * Checked on DOM changes, coalesced into one look per 150 ms: three hit tests along the bar.
 */
function watchMessageBoxes(): void {
  const root = document.documentElement;
  const phone = window.matchMedia('(max-width: 767px)');
  const inBar = (el: Element) => !!el.closest('.MobileTab-bar');
  const hasFieldInBand = (box: Element) => {
    const vh = window.innerHeight;
    const fields = box.matches(FIELD) ? [box] : Array.from(box.querySelectorAll(FIELD));
    return fields.some((f) => {
      const r = f.getBoundingClientRect();
      return r.height > 0 && r.bottom > vh - 60 && r.top < vh;
    });
  };
  // A field has focus and the keyboard is up: the visible part of the screen is well short of its
  // full height. Android keeps the focus after the keyboard is put away, so focus alone won't do.
  let full = window.innerHeight;
  const typing = () => {
    const el = document.activeElement;
    const vv = window.visualViewport;
    const focused = !!el && el !== document.body && el.matches(FIELD) && !inBar(el);
    if (!focused) full = Math.max(window.innerHeight, vv ? vv.height : 0);
    return focused && (!vv || vv.height < full - 120);
  };
  // The first fixed or sticky box with a text field found under the showing bar.
  const boxUnderBar = (): Element | null => {
    for (const x of [0.25, 0.5, 0.75]) {
      const stack = document.elementsFromPoint(window.innerWidth * x, window.innerHeight - 20);
      // What lies under the bar. Something over it (a cookie banner) doesn't hide what it covers.
      const bar = stack.findIndex(inBar);
      if (bar < 0) continue;
      for (const el of stack.slice(bar)) {
        if (inBar(el) || el === document.body || el === root || el.closest('.Composer')) continue;
        const pos = getComputedStyle(el).position;
        if ((pos === 'fixed' || pos === 'sticky') && hasFieldInBand(el)) return el;
      }
    }
    return null;
  };

  const lift = app.forum.attribute('mobileTabPinnedBox') === 'lift';
  // Lifted boxes, with the inline bottom value and priority they had before.
  const lifted = new Map<HTMLElement, [string, string]>();
  const drop = (el: HTMLElement) => {
    const [value, priority] = lifted.get(el)!;
    if (value) el.style.setProperty('bottom', value, priority);
    else el.style.removeProperty('bottom');
    lifted.delete(el);
  };

  let box: Element | null = null;
  let hidden = false;
  let settled = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const update = () => {
    timer = undefined;
    const on = phone.matches;
    const writing = on && typing();
    const look = on && !writing && !hidden && Date.now() >= settled;
    if (lift) {
      lifted.forEach((_, el) => (!on || !el.isConnected || !el.getClientRects().length) && drop(el));
      const found = look ? boxUnderBar() : null;
      if (found instanceof HTMLElement && !lifted.has(found)) {
        lifted.set(found, [found.style.getPropertyValue('bottom'), found.style.getPropertyPriority('bottom')]);
        found.style.setProperty('bottom', 'var(--mobile-tab-height, 0px)', 'important');
      }
    } else {
      if (box && !(box.isConnected && hasFieldInBand(box))) box = null;
      if (look && !box) box = boxUnderBar();
      if (!on) box = null;
    }

    root.classList.toggle('MobileTab--typing', writing);
    root.classList.toggle('MobileTab--yield', !!box);
    const nowHidden = writing || !!box;
    if (hidden && !nowHidden) {
      // Back on screen: give boxes that sit above it time to move back up before looking again.
      settled = Date.now() + 400;
      setTimeout(later, 450);
    }
    hidden = nowHidden;
  };
  function later() {
    if (timer === undefined) timer = setTimeout(update, 150);
  }

  new MutationObserver(later).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'hidden'],
  });
  document.addEventListener('focusin', update);
  document.addEventListener('focusout', later);
  window.addEventListener('resize', later);
  window.visualViewport?.addEventListener('resize', later);
  phone.addEventListener('change', update);
  update();
}

app.initializers.add(EXTENSION_ID, () => {
  extend(app, 'mount', () => {
    if (document.getElementById(MOUNT_ID)) return;

    const el = document.createElement('div');
    el.id = MOUNT_ID;
    document.body.appendChild(el);
    m.mount(el, BottomBar);

    document.documentElement.classList.add('has-mobile-tab');
    watchMessageBoxes();
  });
});
