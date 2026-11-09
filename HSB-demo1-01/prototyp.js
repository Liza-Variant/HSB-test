/* Liten körmiljö för HSB-prototypen: renderar sidmallen och hanterar klick (menyer, filter, frågor). */
(function () {
  var tpl = document.getElementById('sida');
  var root = document.getElementById('app');
  var code = document.getElementById('logik').textContent;
  var comp;

  function DCLogic() { this.props = {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    this.state = Object.assign({}, this.state, patch);
    render();
  };
  DCLogic.prototype.forceUpdate = function () { render(); };

  var Component = new Function('DCLogic', code + '\nreturn Component;')(DCLogic);
  comp = new Component();
  comp.props = comp.props || {};
  comp.state = comp.state || {};

  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var ONLY = /^\{\{\s*([^}]+?)\s*\}\}$/;

  function lookup(scope, path) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    var parts = path.split('.');
    var v = scope;
    for (var i = 0; i < parts.length; i++) {
      if (v == null) return undefined;
      v = v[parts[i]];
    }
    return v;
  }

  function interp(str, scope) {
    return str.replace(HOLE, function (_, p) {
      var v = lookup(scope, p);
      return v == null ? '' : String(v);
    });
  }

  function procAttrs(el, scope) {
    Array.prototype.slice.call(el.attributes).forEach(function (a) {
      if (a.value.indexOf('{{') === -1) return;
      var m = a.value.match(ONLY);
      var name = a.name;
      if (m) {
        var v = lookup(scope, m[1]);
        if (name.slice(0, 2) === 'on') {
          el.removeAttribute(name);
          if (typeof v === 'function') el.addEventListener(name.slice(2), v);
          return;
        }
        if (typeof v === 'boolean') {
          if (name.indexOf('aria-') === 0) el.setAttribute(name, String(v));
          else if (v) el.setAttribute(name, '');
          else el.removeAttribute(name);
          return;
        }
        if (v == null) { el.removeAttribute(name); return; }
        el.setAttribute(name, String(v));
      } else {
        el.setAttribute(name, interp(a.value, scope));
      }
    });
  }

  function proc(node, scope) {
    Array.prototype.slice.call(node.childNodes).forEach(function (ch) {
      if (ch.nodeType === 3) {
        if (ch.nodeValue.indexOf('{{') !== -1) ch.nodeValue = interp(ch.nodeValue, scope);
        return;
      }
      if (ch.nodeType !== 1) return;
      var kind = ch.tagName === 'TEMPLATE' ? ch.getAttribute('data-sc') : null;
      if (kind === 'for') {
        var lm = (ch.getAttribute('list') || '').match(ONLY);
        var list = lm ? lookup(scope, lm[1]) : [];
        var as = ch.getAttribute('as') || 'item';
        var frag = document.createDocumentFragment();
        (list || []).forEach(function (it, i) {
          var c = ch.content.cloneNode(true);
          var s = Object.create(scope);
          s[as] = it; s.$index = i;
          proc(c, s);
          frag.appendChild(c);
        });
        ch.replaceWith(frag);
        return;
      }
      if (kind === 'if') {
        var vm = (ch.getAttribute('value') || '').match(ONLY);
        var ok = vm ? lookup(scope, vm[1]) : false;
        if (ok) {
          var c2 = ch.content.cloneNode(true);
          proc(c2, scope);
          ch.replaceWith(c2);
        } else {
          ch.remove();
        }
        return;
      }
      procAttrs(ch, scope);
      proc(ch, scope);
    });
  }

  function render() {
    var vals = comp.renderVals ? comp.renderVals() : {};
    var frag = tpl.content.cloneNode(true);
    proc(frag, vals || {});
    root.replaceChildren(frag);
  }

  render();
})();
