(function () {
  var digits = '٠١٢٣٤٥٦٧٨٩';
  var state = { saved: null, busy: false, pass: false };

  var CSS = '.pf-err{display:block;color:#ff8a80;font-size:12px;margin-top:6px;line-height:1.6}'
    + '.pf-bad{border-color:#e05555 !important;box-shadow:0 0 0 2px rgba(224,85,85,.18) !important}'
    + '.pf-note{display:block;color:#f0c35a;font-size:12px;margin-top:6px;line-height:1.6}';
  var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

  function F() {
    var form = document.querySelector('.se-form'); if (!form) return null;
    var sels = [].slice.call(form.querySelectorAll('select'));
    var inputs = [].slice.call(form.querySelectorAll('input'));
    var code = inputs.filter(function (i) { return !i.placeholder && i.type !== 'date'; })[0];
    return {
      name: form.querySelector('input[placeholder^="الاسم"]'),
      phone: form.querySelector('input[placeholder="01000000000"]'),
      gov: sels[0],
      qual: form.querySelector('input[placeholder^="مثال: دبلوم"]'),
      job: sels[1],
      code: code,
      method: sels[2],
      date: form.querySelector('input[type=date]'),
      notes: form.querySelector('textarea')
    };
  }

  var onlineJobs = null, hookedSel = null, tries = 0;

  function allowsOnline(title) {
    if (onlineJobs) return onlineJobs[title] === 1;
    return /كول سنتر|call ?center/i.test(title || '');
  }

  function findOpt(sel, val) {
    return [].slice.call(sel.options).filter(function (o) { return o.value === val; })[0] || null;
  }

  function applyMethodRule() {
    var f = F(); if (!f || !f.job || !f.method) return;
    var online = findOpt(f.method, 'أونلاين');
    var office = findOpt(f.method, 'من المقر');
    if (!online || !office) return;
    if (!f.job.value) {
      if (online.disabled) online.disabled = false;
      var lab0 = f.method.closest('label'); var n0 = lab0 && lab0.querySelector('.pf-note');
      if (n0) n0.remove();
      return;
    }
    var allow = allowsOnline(f.job.value);
    if (online.disabled === allow) online.disabled = !allow;
    if (!allow && f.method.value !== office.value) {
      try { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(f.method, office.value); }
      catch (e) { f.method.value = office.value; }
    }
    var lab = f.method.closest('label');
    if (!lab) return;
    var n = lab.querySelector('.pf-note');
    if (!allow && !n) {
      n = document.createElement('span'); n.className = 'pf-note';
      n.textContent = 'الوظيفة دي التقديم عليها من المقر بس.';
      lab.appendChild(n);
    } else if (allow && n) { n.remove(); }
  }

  function hookJob() {
    var f = F();
    if (!f || !f.job) { if (tries++ < 40) setTimeout(hookJob, 300); return; }
    if (f.job !== hookedSel) {
      hookedSel = f.job;
      f.job.addEventListener('change', applyMethodRule);
      if (!window.__sveMethodTimer) window.__sveMethodTimer = setInterval(applyMethodRule, 500);
    }
    applyMethodRule();
  }

  fetch('/jobs/jobs.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (list) {
    if (Array.isArray(list)) {
      onlineJobs = {};
      list.forEach(function (j) { if (j && j.apply_online) onlineJobs[j.title] = 1; });
    }
    hookJob();
  }).catch(function () { hookJob(); });
  hookJob();

  function cleanPhone(v) {
    return (v || '').replace(/[٠-٩]/g, function (d) { return digits.indexOf(d); })
      .replace(/[\s\-+()]/g, '').replace(/^0020/, '0').replace(/^20(?=1)/, '0');
  }

  var rules = [
    ['name', function (v) { return v.trim().split(/\s+/).filter(function (x) { return x.length > 1; }).length >= 4; },
      'من فضلك اكتب الاسم رباعي كما هو في البطاقة'],
    ['phone', function (v) { return /^01[0125][0-9]{8}$/.test(cleanPhone(v)); },
      'من فضلك اكتب رقم موبايل مصري صحيح (١١ رقم يبدأ بـ 01)'],
    ['gov', function (v) { return !!v; }, 'من فضلك اختر المحافظة'],
    ['job', function (v) { return !!v; }, 'من فضلك اختر الوظيفة المطلوبة'],
    ['code', function (v) { return !!v.trim(); }, 'من فضلك اكتب كود المعلن'],
    ['method', function (v) { return !!v; }, 'من فضلك اختر طريقة التقديم'],
    ['date', function (v) { return !!v.trim(); }, 'من فضلك حدّد ميعاد التقديم']
  ];

  function setErr(el, msg) {
    var lab = el.closest('label'); if (!lab) return;
    var e = lab.querySelector('.pf-err');
    if (msg) {
      if (!e) { e = document.createElement('span'); e.className = 'pf-err'; lab.appendChild(e); }
      e.textContent = msg; el.classList.add('pf-bad');
    } else { if (e) e.remove(); el.classList.remove('pf-bad'); }
  }

  function validate(show) {
    var f = F(); if (!f) return false;
    var ok = true, first = null;
    rules.forEach(function (r) {
      var el = f[r[0]]; if (!el) return;
      var good = r[1](el.value || '');
      if (show) setErr(el, good ? '' : r[2]);
      if (!good) { ok = false; if (!first) first = el; }
    });
    if (!ok && first) first.scrollIntoView({ block: 'center' });
    return ok;
  }

  function payload(f) {
    var allow = allowsOnline(f.job.value);
    var office = findOpt(f.method, 'من المقر');
    var method = (!allow && office) ? office.value : f.method.value;
    return {
      full_name: f.name.value.trim(),
      phone: cleanPhone(f.phone.value),
      governorate: f.gov.value,
      qualification: (f.qual.value || '').trim() || null,
      job_title: f.job.value,
      advertiser_code: (f.code.value || '').trim(),
      apply_method: method,
      apply_date: f.date.value,
      notes: (f.notes.value || '').trim() || null
    };
  }

  function save(body) {
    var CFG = window.SVE_DB || {};
    if (!CFG.url || !CFG.key) return Promise.resolve({ ok: false, reason: 'not_configured' });
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, 9000);
    return fetch(String(CFG.url).replace(/\/+$/, '') + '/rest/v1/applications', {
      method: 'POST',
      headers: {
        'apikey': CFG.key,
        'Authorization': 'Bearer ' + CFG.key,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal'
      },
      body: JSON.stringify(body),
      signal: ctl.signal
    }).then(function (r) {
      clearTimeout(timer);
      return { ok: r.ok, status: r.status };
    }).catch(function (err) {
      clearTimeout(timer);
      return { ok: false, reason: (err && err.name) || 'network' };
    });
  }

  function receiptShown() {
    return [].slice.call(document.querySelectorAll('h1,h2,h3,p,div')).some(function (e) {
      return e.children.length === 0 && e.textContent.trim() === 'إيصال طلب التقديم';
    });
  }

  function fixReceipt() {
    if (!state.body) return;
    var want = { 'طريقة التقديم': state.body.apply_method, 'الوظيفة': state.body.job_title, 'كود المعلن': state.body.advertiser_code };
    var all = [].slice.call(document.querySelectorAll('span,b,strong,div,p,dd,dt'));
    for (var i = 0; i < all.length; i++) {
      var e = all[i];
      if (e.children.length) continue;
      var t = e.textContent.trim();
      if (!want[t]) continue;
      var box = e.parentNode; if (!box) continue;
      var sib = [].slice.call(box.children).filter(function (c) { return c !== e && c.children.length === 0; })[0];
      if (sib && sib.textContent.trim() !== want[t]) sib.textContent = want[t];
    }
  }

  function paintStatus() {
    if (state.saved === null) return;
    fixReceipt();
    if (!receiptShown()) return;
    var actions = document.querySelector('.se-actions');
    if (!actions || document.getElementById('sve-save-status')) return;
    var p = document.createElement('p');
    p.id = 'sve-save-status'; p.className = 'se-muted se-c'; p.style.fontSize = '13px';
    p.textContent = 'التسجيل بيتحفظ بشكل مؤقت، ومش تسجيل رسمي.';
    actions.parentNode.insertBefore(p, actions);
  }
  new MutationObserver(paintStatus).observe(document.body, { childList: true, subtree: true });

  document.addEventListener('click', function (e) {
    var b = e.target.closest('.se-form button.se-gold');
    if (!b) return;
    if (state.pass) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (state.busy) return;
    applyMethodRule();
    if (!validate(true)) return;
    var f = F(); if (!f) return;

    state.busy = true; state.saved = null;
    var label = b.textContent;
    b.disabled = true; b.style.opacity = '.7'; b.textContent = 'جاري إرسال الطلب…';

    var body = payload(f);
    state.body = body;
    save(body).then(function (res) {
      state.saved = !!res.ok; state.busy = false;
      b.disabled = false; b.style.opacity = ''; b.textContent = label;
      var realOpen = window.open;
      window.open = function () { return null; };
      state.pass = true;
      try { b.click(); } finally { state.pass = false; window.open = realOpen; }
      setTimeout(paintStatus, 30);
    });
  }, true);

  document.addEventListener('input', function (e) {
    setTimeout(applyMethodRule, 0);
    var f = F(); if (!f) return;
    for (var k in f) {
      if (f[k] === e.target) {
        var r = rules.filter(function (x) { return x[0] === k; })[0];
        if (r && r[1](e.target.value || '')) setErr(e.target, '');
      }
    }
  }, true);

  document.addEventListener('click', function (e) {
    var t = e.target.closest('button,a'); if (!t) return;
    if ((t.textContent || '').trim() === 'تسجيل طلب جديد') state.saved = null;
  }, true);
})();
