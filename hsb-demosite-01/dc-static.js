/* Liten körmiljö för de exporterade prototypsidorna: mallar, state och klick. */
(function () {
  'use strict';
  var tpl = document.getElementById('dc-tpl');
  var root = document.getElementById('dc-root');
  var logicSrc = document.getElementById('dc-logic').textContent;

  function DCLogic() { this.state = {}; this.props = {}; }
  DCLogic.prototype.setState = function (patch) {
    this.state = Object.assign({}, this.state || {}, patch);
    render();
  };
  var Component = new Function('DCLogic', logicSrc + '\nreturn Component;')(DCLogic);
  var comp = new Component();
  if (!comp.state) comp.state = {};
  if (!comp.props) comp.props = {};

  var handlers = [];
  var EVENTS = { onclick: 'click', onchange: 'input', oninput: 'input' };
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var WHOLE = /^\{\{\s*([^}]+?)\s*\}\}$/;

  function lookup(path, scopes) {
    var parts = path.split('.');
    for (var i = scopes.length - 1; i >= 0; i--) {
      if (scopes[i] && Object.prototype.hasOwnProperty.call(scopes[i], parts[0])) {
        var v = scopes[i];
        for (var j = 0; j < parts.length; j++) { if (v == null) return undefined; v = v[parts[j]]; }
        return v;
      }
    }
    return undefined;
  }
  function str(v) { return v == null ? '' : String(v); }
  function interp(text, scopes) { return text.replace(HOLE, function (_, p) { return str(lookup(p, scopes)); }); }

  function processChildren(nodes, scopes, out) {
    for (var i = 0; i < nodes.length; i++) processNode(nodes[i], scopes, out);
  }
  function processNode(node, scopes, out) {
    if (node.nodeType === 3) { out.appendChild(document.createTextNode(interp(node.nodeValue, scopes))); return; }
    if (node.nodeType !== 1) return;
    if (node.tagName === 'TEMPLATE' && node.hasAttribute('data-sc-for')) {
      var m = WHOLE.exec(node.getAttribute('list') || '');
      var list = m ? lookup(m[1], scopes) : [];
      var as = node.getAttribute('as') || 'item';
      (list || []).forEach(function (item, idx) {
        var sc = {}; sc[as] = item; sc.$index = idx;
        processChildren(node.content.childNodes, scopes.concat([sc]), out);
      });
      return;
    }
    if (node.tagName === 'TEMPLATE' && node.hasAttribute('data-sc-if')) {
      var mm = WHOLE.exec(node.getAttribute('value') || '');
      if (mm ? lookup(mm[1], scopes) : false) processChildren(node.content.childNodes, scopes, out);
      return;
    }
    var el = node.cloneNode(false);
    for (var a = node.attributes.length - 1; a >= 0; a--) {
      var attr = node.attributes[a];
      var name = attr.name, val = attr.value;
      var lname = name.toLowerCase();
      if (EVENTS[lname]) {
        el.removeAttribute(name);
        var hm = WHOLE.exec(val);
        var fn = hm ? lookup(hm[1], scopes) : null;
        if (typeof fn === 'function') {
          handlers.push(fn);
          el.setAttribute('data-dc-' + EVENTS[lname], String(handlers.length - 1));
        }
        continue;
      }
      if (val.indexOf('{{') >= 0) el.setAttribute(name, interp(val, scopes));
    }
    if (node.tagName === 'TEMPLATE') { processChildren(node.content.childNodes, scopes, el.content); }
    else processChildren(node.childNodes, scopes, el);
    out.appendChild(el);
  }

  function render() {
    handlers = [];
    var vals = comp.renderVals ? comp.renderVals() : {};
    var next = document.createElement('div');
    next.id = 'dc-root';
    processChildren(tpl.content.childNodes, [vals], next);
    window.morphdom(root, next, {
      onBeforeElUpdated: function (from, to) {
        if (from.tagName === 'INPUT' && from.type !== 'range') {
          if (from.type === 'checkbox' || from.type === 'radio') to.checked = from.checked;
          else to.value = from.value;
        }
        if (from.tagName === 'SELECT') to.value = from.value;
        return true;
      }
    });
  }

  ['click', 'input'].forEach(function (type) {
    document.addEventListener(type, function (e) {
      var t = e.target.closest ? e.target.closest('[data-dc-' + type + ']') : null;
      if (!t || !root.contains(t)) return;
      var fn = handlers[Number(t.getAttribute('data-dc-' + type))];
      if (fn) fn(e);
    });
  });

  render();
})();
