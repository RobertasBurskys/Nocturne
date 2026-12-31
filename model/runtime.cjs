/* Shared by training and the generated browser file. No DOM, file, or network access. */
function makeLocalAgent(model) {
  'use strict';
  const actions = ['search', 'submit', 'result', 'play', 'fullscreen'];
  const norm = value => String(value || '').slice(0, 600)
    .normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '')
    .replace(/[▶►⏵⏯]/g, ' play ').replace(/⛶/g, ' fullscreen ')
    .replace(/[🔍🔎]/gu, ' search ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const contains = (list, phrase) => !!phrase && (' ' + list + ' ').includes(' ' + phrase + ' ');
  const years = text => text.match(/\b(?:18|19|20)\d\d\b/g) || [];
  const danger = /\b(?:ads?|adverts?|advertisements?|advertising|sponsor|sponsored|downloads?|install|upload|upgrade|extensions?|subscribe|subscription|unsubscribe|payment|checkout|pay|rent|purchase|buy|cart|shop|shopping|order|credit card|register|signup|sign up|sign in|sign out|log in|log out|login|logout|password|passcode|permissions?|allow|grant|cookies?|accept|consent|notifications?|share|external|open app|report|remove|delete|erase|clear data|free trial|bonus|casino|gambling|unlock|verify|captcha|popup|gift|promoted)\b/;
  const preview = /\b(?:trailers?|teasers?|clips?|samples?|previews?|extras|behind the scenes|recap|featurette|interview|shorts?|reel|watch next|next episode|episode guide|coming soon|unavailable|not available)\b/;

  function describe(control, request) {
    const c = control || {}, r = request || {};
    const type = norm(c.type), tag = norm(c.tag), role = norm(c.role);
    const title = norm(r.title), year = norm(r.year);
    const labels = [c.text, c.aria, c.title, c.placeholder].map(norm).filter(Boolean);
    const text = [...new Set(labels)].join(' ');
    const context = norm(c.context);
    const endpoint = String(c.href || '').trim().slice(0, 500);
    let url = endpoint;
    try { url = decodeURIComponent(endpoint); } catch (_) {}
    const path = norm(url.split(/[?#]/)[0]);
    const exact = labels.some(t => t === title || t === title + ' ' + year);
    const match = labels.some(t => contains(t, title));
    const contextual = contains(context, title);
    const field = role === 'searchbox' || role === 'textbox' || tag === 'textarea' ||
      (tag === 'input' && ['', 'text', 'search'].includes(type)) || (!tag && type === 'search');
    const button = tag === 'button' || role === 'button' || ['button', 'submit', 'image'].includes(type);
    const link = tag === 'a' || role === 'link' || !!endpoint;
    const nonText = tag === 'input' && !field && !button;
    const badScheme = /^(?:javascript|data|vbscript|mailto|tel|intent):/i.test(endpoint);
    // A second film year in a result can signal a remake. Ignore the title itself
    // before comparing years, so a title such as "1917" is never treated as a year.
    const stripped = title ? text.split(title).join(' ') : text;
    const wrongYear = !!year && years(stripped).some(y => y !== year);
    // Ignore decimal star ratings for sequel detection only. Keep title/year and safety checks intact.
    const sequelLabels = [c.text,c.aria,c.title,c.placeholder].map(v=>norm(String(v||'').replace(/\b(?:10|[0-9])[.,]\d{1,2}\b/g,' ')));
    const sequel = !!title && match && sequelLabels.some(t => {
      const at = (' ' + t + ' ').indexOf(' ' + title + ' ');
      if (at < 0) return false;
      const tail = t.slice(at + title.length).trim().split(' ');
      return /^(?:[2-9]|ii|iii|iv|v|vi|vii|viii|ix|x)$/.test(tail[0]) ||
        (tail[0] === 'part' && /^(?:[2-9]|ii|iii|iv)$/.test(tail[1]));
    });
    const denied = !!(c.disabled || c.hidden || nonText || badScheme ||
      /^(?:file|password|email|tel|url|reset|checkbox|radio|hidden)$/.test(type) ||
      /\b(?:menuitemcheckbox|switch|checkbox|radio|slider)\b/.test(role) ||
      danger.test(text) || danger.test(path) || preview.test(text) || preview.test(path) ||
      /(?:[$£€]\s?\d|\d\s?[$£€])/.test([c.text,c.aria,c.title].join(' ')));
    const search = /\b(?:search|find|lookup|look up|locate|query|explore|discover)\b/.test(text);
    const submit = /\b(?:go|submit|enter|show results|view results|run query|send query)\b/.test(text);
    const movie = /\b(?:movies?|films?|titles?|catalogue|catalog|library|shows?|videos?|series|actor|director)\b/.test(text);
    const play = /\b(?:play|watch|resume|stream|start|continue|replay|restart|begin|view film|view movie)\b/.test(text);
    const full = /\b(?:full screen|fullscreen|expand|maximise|maximize|full size|enter full|enlarge)\b/.test(text);
    const negative = /\b(?:exit|quit|leave|close|minimise|minimize|shrink|small|stop|pause|cancel|disable|hide|dismiss|back|settings|volume|toggle captions|watchlist|watch list|later|autoplay|speed|history|queue|add to|similar|more like|recommendations?|favourite|favorite|bookmark|rate|review|details about|info about|soundtrack|reviews|remove from|cast to|showtimes|images|stills)\b/.test(text);
    const noise = /\b(?:address|mail|newsletter|coupon|zip code|comment|channel|account|code|user|help|support|email|feedback|message|friends|username|people)\b/.test(text);
    // A play button that names a different film deserves less confidence than
    // either a matching title or a plain player transport control.
    const namedElsewhere = !match && !!title && play &&
      /\S/.test(text.replace(/\b(?:play|watch|start|resume|continue|restart|begin|stream|replay|from|the|where|you|left|off|now|feature|main|film|movie|video|in|hd|sd|4k|full|show|at|playback|beginning|again|this|title|button|watching|h|min|s|[0-9]{1,2})\b/g,' '));
    const marks = {
      bias: true, field, button, link, named: !!text, contextual, match, exact, full, play, movie,
      search, submit, noise, negative, wrongYear, sequel,
      searchType: type === 'search' || role === 'searchbox',
      submitType: type === 'submit',
      prompt: !!norm(c.placeholder),
      year: !!year && contains(text, year),
      pathMatch: contains(path, title),
      roleResult: role === 'option' || role === 'listitem' || tag === 'article',
      feature: /\b(?:now|feature|full movie|full film|from beginning|from start|from the start|main feature|in hd)\b/.test(text),
      fullButton: full && !field,
      playButton: play && !field,
      searchField: field && search,
      movieField: field && movie,
      searchButton: !field && search,
      submitButton: !field && submit,
      titleButton: !field && match,
      titleLink: link && match,
      titlePlay: match && play,
      titleYear: match && !!year && contains(text, year),
      contextPlay: contextual && play,
      inContext: !!context,
      longLabel: text.length > 110,
      namedElsewhere, unsafe: denied
    };
    return {marks, blocked: denied || negative || noise, field, match, wrongYear, sequel, full, play};
  }

  if (!model) return {actions, describe};
  const {weights, names, threshold} = model;
  function predict(action, c, req) {
    const d = describe(c, req);
    // Hard exclusions complement the learned ranking. The caller remains responsible
    // for ensuring origin, visibility, and action permissions before any click.
    if (d.blocked || (action === 'search') !== d.field) return 0;
    if (action === 'result' && !d.match) return 0;
    if ((action === 'result' || action === 'play') && (d.wrongYear || d.sequel)) return 0;
    if (action === 'play' && !d.play) return 0;
    if (action === 'fullscreen' && !d.full) return 0;
    const w = weights[action];
    let logit = 0;
    for (let i = 0; i < names.length; ++i) if (d.marks[names[i]]) logit += w[i];
    return 1 / (1 + Math.exp(-logit));
  }
  function rank(action, candidates, request) {
    if (!actions.includes(action) || !Array.isArray(candidates)) return [];
    return candidates.map((c, index) => ({index, score: predict(action, c, request)}))
      .sort((a, b) => b.score - a.score || a.index - b.index);
  }
  return Object.freeze({
    rank, threshold,
    info: Object.freeze({
      name: 'Local control ranker', version: '1.0.0',
      type: 'Five binary logistic classifiers', features: names.length,
      parameters: names.length * actions.length, trainingRows: model.rows, offline: true
    })
  });
}
module.exports = makeLocalAgent;
