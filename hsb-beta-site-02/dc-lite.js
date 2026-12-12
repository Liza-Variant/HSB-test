/* dc-lite.js – liten körmiljö för de statiska HSB-prototypsidorna.
   Hanterar {{hål}}, <sc-for>, <sc-if>, onClick/onChange och setState. */
(function () {
  'use strict';

  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    this.state = Object.assign({}, this.state, typeof patch === 'function' ? patch(this.state) : patch);
    schedule();
  };
  window.DCLogic = DCLogic;

  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var ONLY_HOLE = /^\{\{\s*([^}]+?)\s*\}\}$/;
  var BOOL_ATTRS = { checked: 1, disabled: 1, hidden: 1, selected: 1, readonly: 1, required: 1, open: 1, multiple: 1 };
  var comp, tpl, root, pending = false;

  function lookup(path, scope) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    var parts = path.split('.'), v = scope;
    for (var i = 0; i < parts.length; i++) {
      if (v == null) return undefined;
      v = v[parts[i]];
    }
    return v;
  }
  function str(v) { return v == null || v === false ? '' : String(v); }
  function interp(text, scope) { return text.replace(HOLE, function (_, p) { return str(lookup(p, scope)); }); }

  function renderChildren(src, scope, out) {
    for (var n = src.firstChild; n; n = n.nextSibling) renderNode(n, scope, out);
  }

  function renderNode(n, scope, out) {
    if (n.nodeType === 3) { out.appendChild(document.createTextNode(interp(n.nodeValue, scope))); return; }
    if (n.nodeType !== 1) return;
    var tag = n.localName;
    if (tag === 'sc-if') {
      var m = ONLY_HOLE.exec(n.getAttribute('value') || '');
      var val = m ? lookup(m[1], scope) : n.getAttribute('value');
      if (val && val !== 'false') renderChildren(n, scope, out);
      return;
    }
    if (tag === 'sc-for') {
      var lm = ONLY_HOLE.exec(n.getAttribute('list') || '');
      var list = lm ? lookup(lm[1], scope) : null;
      var as = n.getAttribute('as') || 'item';
      var idx = n.getAttribute('index');
      (list || []).forEach(function (item, i) {
        var s = Object.create(scope); s[as] = item; if (idx) s[idx] = i;
        renderChildren(n, s, out);
      });
      return;
    }
    if (tag === 'helmet') return;
    var el = n.namespaceURI && n.namespaceURI !== 'http://www.w3.org/1999/xhtml'
      ? document.createElementNS(n.namespaceURI, n.tagName)
      : document.createElement(tag);
    el.__h = {};
    for (var i = 0; i < n.attributes.length; i++) {
      var a = n.attributes[i], name = a.name, raw = a.value;
      if (/^hint-/.test(name)) continue;
      var only = ONLY_HOLE.exec(raw);
      if (/^on[a-z]+$/i.test(name)) {
        var fn = only ? lookup(only[1], scope) : null;
        if (typeof fn === 'function') el.__h[name.slice(2).toLowerCase()] = fn;
        continue;
      }
      if (only) {
        var v = lookup(only[1], scope);
        if (/^(aria-|data-)/.test(name)) { el.setAttribute(name, v == null ? '' : String(v)); continue; }
        if (BOOL_ATTRS[name.toLowerCase()]) { if (v && v !== 'false') el.setAttribute(name, ''); continue; }
        if (v == null || v === false) continue;
        el.setAttribute(name, v === true ? '' : String(v));
      } else {
        el.setAttribute(name, interp(raw, scope));
      }
    }
    var kids = (tag === 'template') ? null : n;
    if (kids) renderChildren(kids.content || kids, scope, el);
    out.appendChild(el);
  }

  var EVENTS = ['click', 'change', 'input', 'submit', 'keydown', 'focus', 'blur', 'mouseenter', 'mouseleave'];
  function applyHandlers(target, h) {
    target.__h = h;
    EVENTS.forEach(function (ev) {
      var fn = h[ev] || (ev === 'input' && h.change && /^(INPUT|TEXTAREA)$/.test(target.tagName) && target.type !== 'checkbox' && target.type !== 'radio' ? h.change : null);
      target['on' + ev] = fn ? function (e) { return fn.call(comp, e); } : null;
    });
  }

  function patch(oldN, newN) {
    if (oldN.nodeType !== newN.nodeType || oldN.nodeName !== newN.nodeName) {
      oldN.parentNode.replaceChild(newN, oldN);
      walkHandlers(newN);
      return;
    }
    if (oldN.nodeType === 3) { if (oldN.nodeValue !== newN.nodeValue) oldN.nodeValue = newN.nodeValue; return; }
    var i, a;
    for (i = oldN.attributes.length - 1; i >= 0; i--) {
      a = oldN.attributes[i];
      if (!newN.hasAttribute(a.name)) oldN.removeAttribute(a.name);
    }
    for (i = 0; i < newN.attributes.length; i++) {
      a = newN.attributes[i];
      if (oldN.getAttribute(a.name) !== a.value) {
        oldN.setAttribute(a.name, a.value);
        if (a.name === 'value' && 'value' in oldN) oldN.value = a.value;
      }
    }
    if (oldN.tagName === 'INPUT') {
      var c = newN.hasAttribute('checked');
      if (oldN.checked !== c && (oldN.type === 'checkbox' || oldN.type === 'radio') && newN.__h && (newN.__h.click || newN.__h.change)) oldN.checked = c;
    }
    applyHandlers(oldN, newN.__h || {});
    patchChildren(oldN, newN);
  }
  function patchChildren(oldP, newP) {
    var o = Array.prototype.slice.call(oldP.childNodes), n = Array.prototype.slice.call(newP.childNodes);
    for (var i = 0; i < n.length; i++) {
      if (i < o.length) patch(o[i], n[i]);
      else { oldP.appendChild(n[i]); walkHandlers(n[i]); }
    }
    for (var j = n.length; j < o.length; j++) oldP.removeChild(o[j]);
  }
  function walkHandlers(node) {
    if (node.nodeType !== 1) return;
    applyHandlers(node, node.__h || {});
    for (var c = node.firstChild; c; c = c.nextSibling) walkHandlers(c);
  }

  function render() {
    pending = false;
    var vals;
    try { vals = comp.renderVals() || {}; } catch (e) { console.error(e); vals = {}; }
    var frag = document.createElement('div');
    renderChildren(tpl.content, vals, frag);
    patchChildren(root, frag);
  }
  function schedule() { if (!pending) { pending = true; Promise.resolve().then(render); } }

  function boot() {
    tpl = document.getElementById('dc-template');
    root = document.getElementById('dc-root');
    var src = document.getElementById('dc-logic');
    var props = {};
    try {
      var decl = JSON.parse(src.getAttribute('data-props') || '{}');
      Object.keys(decl).forEach(function (k) { if (k.charAt(0) !== '$' && decl[k] && 'default' in decl[k]) props[k] = decl[k]['default']; });
    } catch (e) { /* inga props */ }
    var Component = new Function('DCLogic', src.textContent + '\n;return Component;')(DCLogic);
    comp = new Component(props);
    comp.props = Object.assign({}, props, comp.props || {});
    if (!comp.state) comp.state = {};
    document.addEventListener('submit', function (e) { e.preventDefault(); });
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
