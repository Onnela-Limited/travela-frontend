import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const jsx = require('react/jsx-runtime');
const compiled = ts.transpileModule(readFileSync(new URL('../src/components/checkout/PartnerReferralDialog.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const tick = () => new Promise(resolve => setImmediate(resolve));
async function mountDialog({ saved = null, change } = {}) {
  const states = [], effects = [], calls = [];
  const continued = [];
  const props = { onContinue: code => continued.push(code) };
  let cursor = 0, first = true, tree;
  const hooks = {
    useState(initial) {
      const i = cursor++;
      if (!(i in states)) states[i] = initial;
      return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }];
    },
    useRef(initial) { const i = cursor++; return states[i] ??= { current: initial }; },
    useEffect(effect) { if (first) effects.push(effect); },
  };
  const exports = {};
  vm.runInNewContext(compiled, { exports, AbortController, Error, fetch: async () => ({ ok: true, json: async () => ({ referral: saved ? { code: saved } : null }) }), require: name => {
    if (name === 'react') return hooks;
    if (name === 'react/jsx-runtime') return jsx;
    if (name === 'lucide-react') return { ArrowRight: () => null, Tag: () => null, X: () => null };
    if (name === '@/lib/referral-client') return { changeReferral: async code => {
      calls.push(code);
      return change ? change(code) : { referral: code ? { code } : null };
    } };
    throw new Error(`Unexpected import: ${name}`);
  } });
  function render() { cursor = 0; tree = exports.default(props); first = false; return tree; }
  function elements(node) {
    if (!node || typeof node !== 'object') return [];
    const children = node.props?.children;
    return [node, ...[children].flat(Infinity).flatMap(elements)];
  }
  const find = predicate => elements(tree).find(predicate);
  render(); effects.forEach(effect => effect()); await tick(); render();
  return { calls, render, find, continued, text: () => {
    const text = node => typeof node === 'string' ? node : !node || typeof node !== 'object' ? '' : [node.props?.children].flat(Infinity).map(text).join(' ');
    return text(tree);
  }, edit: value => find(el => el.type === 'input').props.onChange({ target: { value } }) };
}

const childButton = (ui, label) => ui.find(el => el.type === 'button' && el.props.children === label);
const submitCode = ui => ui.find(el => el.type === 'form').props.onSubmit({ preventDefault() {} });

test('the bundle referral popup reveals the field only when the guest chooses to enter a code', async () => {
  const ui = await mountDialog();
  assert.match(ui.text(), /Do you have a referral code/);
  assert.equal(ui.find(el => el.type === 'input'), undefined);
  childButton(ui, 'Yes, enter a code').props.onClick();
  ui.render();
  ui.edit('BAD');
  ui.render();
  submitCode(ui);
  ui.render();
  assert.match(ui.text(), /8-character referral code/);
  assert.deepEqual(ui.calls, []);

  ui.edit(' trv-2lalhkyy ');
  ui.render();
  assert.deepEqual(ui.calls, []);
  submitCode(ui);
  await tick();
  assert.deepEqual(ui.calls, ['2LALHKYY']);
  assert.deepEqual(ui.continued, ['2LALHKYY']);
});

test('an existing referral can be used or removed before entering checkout', async () => {
  const saved = '2LALHKYY';
  const keep = await mountDialog({ saved });
  assert.match(keep.text(), /2LALHKYY/);
  const useSaved = keep.find(el => el.type === 'button' && Array.isArray(el.props.children)
    && el.props.children[0].trim() === 'Use saved code');
  useSaved.props.onClick();
  assert.deepEqual(keep.calls, []);
  assert.deepEqual(keep.continued, [saved]);

  let finish;
  const skip = await mountDialog({ saved, change: () => new Promise(resolve => { finish = resolve; }) });
  childButton(skip, 'Continue without a code').props.onClick();
  assert.deepEqual(skip.calls, [null]);
  assert.deepEqual(skip.continued, []);
  finish({ referral: null });
  await tick();
  assert.deepEqual(skip.continued, [null]);
});

test('a rejected referral stays in the popup and the guest can skip it', async () => {
  const ui = await mountDialog({ change: async code => {
    if (code) throw new Error('Enter an active partner code.');
    return { referral: null };
  } });
  childButton(ui, 'Yes, enter a code').props.onClick();
  ui.render();
  ui.edit('2LALHKYY');
  ui.render();
  submitCode(ui);
  await tick();
  ui.render();
  assert.match(ui.text(), /Enter an active partner code/);
  assert.deepEqual(ui.continued, []);
  childButton(ui, 'Continue without a code').props.onClick();
  await tick();
  assert.deepEqual(ui.calls, ['2LALHKYY', null]);
  assert.deepEqual(ui.continued, [null]);
});
