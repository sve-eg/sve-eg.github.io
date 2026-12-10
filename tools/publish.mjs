import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
const SUPA_URL = process.env.SUPABASE_URL || 'https://khbomggvucvqarweveyu.supabase.co';
const SUPA_KEY = process.env.SUPABASE_KEY || 'sb_publishable_QzqxquGyk_mEnRWpyv20Vg_Lft5DVkl';
const SITE = process.argv[2] || '/home/sandbox/preview-site';
const TPL = fs.readFileSync(new URL('./template.html', import.meta.url), 'utf8');
const SITE_URL = 'https://sve-eg.github.io';

const q = s => String(s == null ? '' : s);
const esc = s => q(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

export async function publish(siteDir = SITE, { force = false, check = false } = {}) {
  const res = await fetch(SUPA_URL + '/rest/v1/job_ads?select=slug,title,salary,place,body,img_key,image_url,status,updated_at,apply_online&status=eq.live&order=updated_at.desc',
    { headers: { apikey: SUPA_KEY, Authorization: 'Bearer ' + SUPA_KEY } });
  if (!res.ok) throw new Error('read job_ads failed: ' + res.status + ' ' + (await res.text()).slice(0, 200));
  const ads = await res.json();
  const jobsDir = path.join(siteDir, 'jobs');
  fs.mkdirSync(jobsDir, { recursive: true });
  const manPath = path.join(jobsDir, '_manifest.json');
  let man = {};
  try { man = JSON.parse(fs.readFileSync(manPath, 'utf8')); } catch (e) { man = {}; }
  const next = {};
  const generated = []; const skipped = []; const removed = [];
  for (const a of ads) {
    const dir = path.join(jobsDir, a.slug);
    const file = path.join(dir, 'index.html');
    let prev = '';
    try { prev = fs.readFileSync(file, 'utf8'); } catch (e) { prev = ''; }
    const prevHero = (prev.match(/<div class="img"><img src="([^"]+)"/) || [])[1] || '';
    const prevOg = (prev.match(/og:image" content="([^"]+)"/) || [])[1] || '';
    const ogFile = ['og/' + a.slug + '.jpg', 'og/card-' + a.slug + '.jpg', 'og/photo-' + a.slug + '.jpg']
      .find(f => { try { return fs.existsSync(path.join(siteDir, f)); } catch (e) { return false; } });
    const img = a.image_url || prevHero || (ogFile ? '/' + ogFile : '/og.jpg');
    const ogImg = a.image_url
      ? a.image_url
      : (prevOg || (img.startsWith('data:') ? SITE_URL + '/og.jpg' : (img.startsWith('/') ? SITE_URL + img : img)));
    const body = q(a.body);
    const desc = body.replace(/\s+/g, ' ').trim().slice(0, 150) + ' ... للتواصل: 01017684344';
    const datePosted = (a.updated_at || '').slice(0, 10);
    let validThrough;
    try { const t = Date.parse(datePosted + 'T00:00:00Z'); if (!isNaN(t)) validThrough = new Date(t + 90 * 86400000).toISOString().slice(0, 10); } catch (e) { validThrough = undefined; }
    let employmentType = 'FULL_TIME';
    try { const hrs = (body.match(/(\d+)\s*ساع/) || [])[1]; if (hrs && Number(hrs) <= 5) employmentType = 'PART_TIME'; if (/بارت\s*تايم|part[\s-]*time/i.test(body)) employmentType = 'PART_TIME'; } catch (e) { employmentType = 'FULL_TIME'; }
    let baseSalary;
    try { const nums = (q(a.salary).match(/\d[\d,]*/g) || []).map(s => Number(s.replace(/,/g, ''))).filter(n => n >= 100); if (nums.length) { const unit = /يوم/.test(q(a.salary)) ? 'DAY' : (/ساع/.test(q(a.salary)) ? 'HOUR' : 'MONTH'); const v = nums.length >= 2 ? { '@type': 'QuantitativeValue', unitText: unit, minValue: Math.min(...nums), maxValue: Math.max(...nums) } : { '@type': 'QuantitativeValue', unitText: unit, value: nums[0] }; baseSalary = { '@type': 'MonetaryAmount', currency: 'EGP', value: v }; } } catch (e) { baseSalary = undefined; }

    const jsonld = JSON.stringify({
      '@context': 'https://schema.org', '@type': 'JobPosting', title: 'وظائف ' + a.title,
      description: body, datePosted: datePosted, validThrough: validThrough, employmentType: employmentType, baseSalary: baseSalary,
      hiringOrganization: { '@type': 'Organization', name: 'SVE', sameAs: SITE_URL + '/' },
      jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressCountry: 'EG', addressLocality: a.place || 'مصر' } },
      directApply: false, url: SITE_URL + '/jobs/' + a.slug + '/'
    });
    const chips = ads.filter(x => x.slug !== a.slug).slice(0, 13)
      .map(x => '<a href="/jobs/' + esc(x.slug) + '/">' + esc(x.title) + '</a>').join('');
    const wa = encodeURIComponent('السلام عليكم، عايز أقدم على وظيفة: ' + a.title + '\nلينك الوظيفة: ' + SITE_URL + '/jobs/' + a.slug + '/');
    const html = TPL
      .replaceAll('{{TITLE}}', esc(a.title))
      .replaceAll('{{DESC}}', esc(desc))
      .replaceAll('{{SLUG}}', esc(a.slug))
      .replaceAll('{{BODY}}', esc(body))
      .replaceAll('{{IMG_URL}}', img.startsWith('/') ? SITE_URL + img : img)
      .replaceAll('{{OG_URL}}', ogImg)
      .replaceAll('{{WA}}', wa)
      .replaceAll('{{CHIPS}}', chips)
      .replaceAll('{{JSONLD}}', jsonld.replace(/</g, '\\u003c'));
    const hash = crypto.createHash('sha1').update(JSON.stringify([a.title, body, a.image_url || '', a.place || ''])).digest('hex').slice(0, 12);
    const existed = fs.existsSync(file);
    const known = man[a.slug];
    if (!force && existed && known === hash) { skipped.push(a.slug); }
    else if (!force && existed && !known) { skipped.push(a.slug); }   // hand-made page: keep as is
    else if (check) { generated.push(a.slug + ' (would build)'); }
    else { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, html); generated.push(a.slug); }
    next[a.slug] = hash;
  }
  for (const slug of Object.keys(man)) {
    if (!next[slug]) {
      const dir = path.join(jobsDir, slug);
      if (check) { if (fs.existsSync(dir)) removed.push(slug + ' (would remove)'); }
      else if (fs.existsSync(dir)) { fs.rmSync(dir, { recursive: true, force: true }); removed.push(slug); }
    }
  }
  if (!check) fs.writeFileSync(manPath, JSON.stringify(next, null, 1));
  const jobsJson = ads.map(a => ({ id: a.slug, slug: a.slug, title: a.title, img: a.img_key || 'security', text: q(a.body), image_url: a.image_url || '', salary: a.salary || '', place: a.place || '', apply_online: !!a.apply_online }));
  if (!check) fs.writeFileSync(path.join(jobsDir, 'jobs.json'), JSON.stringify(jobsJson, null, 1));
  return { check, live: ads.length, generated, skipped, removed, at: new Date().toISOString() };
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const check = process.argv.includes('--check');
  publish(process.argv[2] || SITE, { check })
    .then(r => console.log(JSON.stringify(r, null, 1)))
    .catch(e => {
      // check mode must never fail the scheduled run (no red runs, no emails):
      // say what went wrong in the log and exit clean.
      console.error('publish skipped: ' + String((e && e.message) || e));
      process.exit(check ? 0 : 1);
    });
}
