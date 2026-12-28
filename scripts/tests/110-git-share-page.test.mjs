import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { describe, test } from 'node:test';

registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { getMessages } = await import('../../web/src/i18n.ts');
const { afterError, isAnswered, NO_VIEW, orderOf, saidYes, shareLine, shareProblem, withShare } = await import('../../web/src/lib/git-share.ts');

const NOW = new Date(2026, 11, 27, 15, 0).getTime();
const commit = (id) => ({ id, subject: id, author: 'Marie', at: NOW, reports: [], others: 0 });
const share = (more) => ({
  server: { name: 'origin', address: '/srv/a.git' }, branch: 'main', to: 'main', place: 'p', isPublished: true, checkedAt: new Date(2026, 11, 27, 14, 2).getTime(), head: 'h', theirs: 't',
  receive: [], send: [], moreReceive: 0, moreSend: 0, both: [], open: 'a.rptdesign', blocked: null, sendBlocked: null, ...more,
});
const both = [{ path: 'a.rptdesign', mine: 'changed', theirs: 'changed', authors: ['Marie'] }, { path: '__proto__', mine: 'deleted', theirs: 'changed', authors: [] }];
const lines = (one, now = NOW) => ['en', 'fr'].map((lang) => shareLine(one, now, lang, getMessages(lang)));

describe('The line of the team', () => {
  test('how many on each side, and when it was checked', () => {
    assert.deepEqual(lines(share({ receive: [commit('a'), commit('b')], moreReceive: 1, send: [commit('c'), commit('d')] })), ['3 to receive · 2 to send · checked at 02:02 PM', '3 à recevoir · 2 à envoyer · vérifié à 14:02']);
    assert.deepEqual(lines(share()), ['Nothing to receive or to send · checked at 02:02 PM', 'Rien à recevoir ni à envoyer · vérifié à 14:02']);
  });
  test('not checked yet, and checked another day', () => {
    assert.deepEqual(lines(share({ checkedAt: null, send: [commit('a')] })), ['1 to send · not checked yet', '1 à envoyer · pas encore vérifié']);
    // Without a Check nobody can say that there is nothing
    assert.deepEqual(lines(share({ checkedAt: null })), ['Not checked yet', 'Pas encore vérifié']);
    assert.deepEqual(lines(share({ send: [commit('a')] }), NOW + 86_400_000), ['1 to send · checked yesterday at 02:02 PM', '1 à envoyer · vérifié hier à 14:02']);
  });
  test('a branch that the server does not have', () => {
    assert.deepEqual(lines(share({ isPublished: false, theirs: null, send: [commit('a')] })), ['1 to send · new branch for the server · checked at 02:02 PM', '1 à envoyer · nouvelle branche pour le serveur · vérifié à 14:02']);
  });
});

describe('A yes is about what was asked', () => {
  test('each report needs its own answer', () => {
    assert.equal(isAnswered([], {}), true);
    assert.equal(isAnswered(both, {}), false);
    assert.equal(isAnswered(both, { 'a.rptdesign': 'mine' }), false);
    assert.equal(isAnswered(both, { 'a.rptdesign': 'mine', other: 'theirs' }), false);
    assert.equal(isAnswered(both, JSON.parse('{"a.rptdesign":"mine","__proto__":"theirs"}')), true);
  });

  test('its order goes as it was, also when the state has changed since', () => {
    const view = withShare(NO_VIEW, share({ receive: [commit('a')], both: [both[0]] }));
    const order = orderOf('receive', view.share, { 'a.rptdesign': 'mine' });
    assert.deepEqual(order, { action: 'receive', head: 'h', theirs: 't', place: 'p', choices: { 'a.rptdesign': 'mine' }, allowed: {} });
    const asked = afterError(view, order, { code: 'ASK_PROGRAMS', programs: ['post-merge'] });
    assert.deepEqual([asked.question.what, asked.question.names, asked.refusal], ['allowPrograms', ['post-merge'], null]);
    // The team sent again, and the user commits
    const later = withShare(asked, share({ head: 'h2', theirs: 't2', receive: [commit('a'), commit('b')] }));
    assert.deepEqual(saidYes(later.question), { ...order, allowed: { allowPrograms: true } });
    assert.deepEqual(order.allowed, {});
  });

  test('a yes already given goes with the next question', () => {
    let view = withShare(NO_VIEW, share({ isPublished: false, send: [commit('a')] }));
    const order = orderOf('send', view.share, {});
    view = afterError(view, order, { code: 'ASK_PUBLISH', address: '/srv/a.git', branch: 'main' });
    assert.deepEqual([view.question.what, view.question.address, view.question.branch], ['publish', '/srv/a.git', 'main']);
    view = afterError(view, saidYes(view.question), { code: 'ASK_SECRETS', secrets: [{ path: 'a', names: ['Main'] }] });
    assert.deepEqual([view.question.what, view.question.files], ['allowSecrets', [{ path: 'a', names: ['Main'] }]]);
    view = afterError(view, saidYes(view.question), { code: 'ASK_PROGRAMS', programs: ['pre-push'] });
    assert.deepEqual(saidYes(view.question).allowed, { publish: true, allowSecrets: true, allowPrograms: true });
  });

  test('new commits forget the answers given about others, and the same ones keep them', () => {
    const first = share({ receive: [commit('a')], both: [both[0]] });
    const view = { ...withShare(NO_VIEW, first), panel: 'receive', choices: { 'a.rptdesign': 'mine' } };
    assert.deepEqual(withShare(view, { ...first }).choices, { 'a.rptdesign': 'mine' });
    for (const other of [{ head: 'x' }, { theirs: 'x' }, { place: 'x' }]) assert.deepEqual(withShare(view, { ...first, ...other }).choices, {});
    // Nothing left to look at
    assert.equal(withShare(view, share({ theirs: 'x' })).panel, null);
  });

  test('a refusal says for which action, and keeps the words and the files', () => {
    const view = withShare(NO_VIEW, share({ receive: [commit('a')], both }));
    const order = orderOf('receive', view.share, {});
    assert.deepEqual(afterError(view, order, { code: 'WOULD_REPLACE', paths: ['a'] }).refusal, { action: 'receive', code: 'WOULD_REPLACE', said: undefined, paths: ['a'] });
    // The two sides are asked in the panel, with what the server found
    const asked = afterError(withShare(NO_VIEW, share({ receive: [commit('a')] })), order, { code: 'ASK_SIDES', both });
    assert.deepEqual([asked.panel, asked.share.both, asked.question, asked.refusal], ['receive', both, null, null]);
  });
});

test('sending that is not possible closes its panel, and receiving stays', () => {
  const [mine, theirs] = [[commit('a')], [commit('b')]];
  const now = share({ receive: theirs, send: mine, sendBlocked: 'OTHER_ADDRESS' });
  assert.equal(withShare({ ...NO_VIEW, panel: 'send' }, now).panel, null);
  assert.equal(withShare({ ...NO_VIEW, panel: 'receive' }, now).panel, 'receive');
});

test('nothing says that the server does not have the commits when it can still take them', () => {
  for (const lang of ['en', 'fr']) {
    const t = getMessages(lang);
    assert.match(shareProblem(t, 'send', 'MAY_ARRIVE'), lang === 'en' ? /may still arrive/ : /peuvent encore arriver/);
    for (const code of ['STOPPED', 'TOO_SLOW', 'OFFLINE', 'MAY_ARRIVE', 'SEND_UNKNOWN']) assert.doesNotMatch(shareProblem(t, 'send', code), /does not have your commits\.|n’a pas vos commits/);
  }
});

test('each code has its sentence for each action, in both languages', () => {
  const codes = {
    check: ['MERGING', 'NO_BRANCH', 'NO_IDENTITY', 'NO_SERVER', 'NO_COMMIT', 'MANY_SERVERS', 'OTHER_ADDRESS', 'UPSTREAM_GONE', 'STOPPED', 'TOO_SLOW', 'SIGN_IN', 'UNKNOWN_HOST', 'OFFLINE', 'NOT_FOUND', 'REFUSED', 'OLD_GIT', 'ASK_PROGRAMS', 'STILL_WORKING', 'NO_GIT', 'NO_REPOSITORY', 'REPORT_CHANGED', 'GIT_FAILED'],
    receive: ['MOVED', 'ASK_SIDES', 'WOULD_REPLACE', 'UNSAVED', 'OPEN_DELETED', 'LEFT_CHANGED', 'CANNOT_WRITE', 'NOT_AS_MEANT', 'OTHER_CONFLICTS', 'NOT_COMPLETE', 'OLD_GIT', 'NOTHING_TO_RECEIVE', 'STOPPED', 'TOO_SLOW', 'REFUSED', 'STILL_WORKING', 'ASK_PROGRAMS', 'DISK_FULL', 'TOO_LARGE', 'BUSY'],
    send: ['MOVED', 'RECEIVE_FIRST', 'ASK_PUBLISH', 'ASK_SECRETS', 'NOTHING_TO_SEND', 'SEND_UNKNOWN', 'MAY_ARRIVE', 'NOT_FOLLOWED', 'OTHER_ADDRESS', 'STOPPED', 'TOO_SLOW', 'SIGN_IN', 'UNKNOWN_HOST', 'OFFLINE', 'NOT_FOUND', 'REFUSED', 'ASK_PROGRAMS'],
  };
  const [en, fr] = ['en', 'fr'].map(getMessages);
  for (const [action, all] of Object.entries(codes)) {
    for (const code of all) {
      const [inEnglish, inFrench] = [en, fr].map((t) => shareProblem(t, action, code));
      for (const [text, t] of [[inEnglish, en], [inFrench, fr]]) {
        assert.ok(text && text !== t.versions.problemOther && !text.includes('\u2014'), `${action} ${code}`);
        // Those of a commit would be false here
        assert.doesNotMatch(text, /nothing was committed|aucun commit n’a été fait|60 seconds|60 secondes/i, `${action} ${code}`);
      }
      assert.notEqual(inEnglish, inFrench, code);
    }
  }
  assert.notEqual(shareProblem(en, 'send', 'STOPPED'), shareProblem(en, 'receive', 'STOPPED'));
  assert.equal(shareProblem(en, 'send', 'constructor'), shareProblem(en, 'send', undefined));
});
