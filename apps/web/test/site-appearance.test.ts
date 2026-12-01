import {describe,expect,it} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {BackgroundControls} from '../src/BackgroundControls';
import {createSiteAppearanceStore,parseSiteAppearance,siteAppearanceStyle,type SiteAppearance,type SiteAppearanceEnvironment} from '../src/site-appearance';

function browser(saved: string | null = null) {
  let receive: ((value: string | null) => void) | undefined;
  const state = {saved, deniedRead: false, deniedWrite: false, reads: 0, listens: 0, stops: 0, seed: 27, writes: [] as string[], applied: [] as SiteAppearance[]};
  const environment: SiteAppearanceEnvironment = {
    read() { state.reads++; if (state.deniedRead) throw Error('Storage denied'); return state.saved; },
    write(value) { if (state.deniedWrite) throw Error('Storage denied'); state.saved = value; state.writes.push(value); },
    apply(preference) { state.applied.push(preference); },
    listen(listener) { state.listens++; receive = listener; return () => { state.stops++; receive = undefined; }; },
  };
  return {state,environment,storageEvent(value: string | null) { state.saved = value; receive?.(value); }};
}

describe('Browser-local site appearance',()=>{
  it.each(['christmas', 'hanukkah', 'winter'] as const)('persists and synchronizes the %s background', mode => {
    const tab=browser(), store=createSiteAppearanceStore(tab.environment);store.choose(mode);
    expect(parseSiteAppearance(tab.state.saved)).toEqual({v:1,mode});
    const next=browser(tab.state.saved), reloaded=createSiteAppearanceStore(next.environment);reloaded.init();
    expect(reloaded.getSnapshot().preference).toEqual({v:1,mode});
    expect(siteAppearanceStyle(reloaded.getSnapshot().preference).image).toBe(`url("/seasonal-${mode}.svg")`);
    tab.storageEvent(JSON.stringify({v:1,mode}));expect(tab.state.applied.at(-1)).toEqual({v:1,mode});
    expect(tab.state.writes).toHaveLength(1);
    expect(parseSiteAppearance(JSON.stringify({v:1,mode,image:'https://example.test'}))).toEqual({v:1,mode:'clean'});
  });
  it('initializes synchronously once with the exact neutral Clean theme and no storage write',()=>{
    const tab=browser(),store=createSiteAppearanceStore(tab.environment);let updates=0;
    store.subscribe(()=>updates++);store.init();store.init();
    expect(tab.state.applied).toEqual([{v:1,mode:'clean'}]);expect(tab.state.reads).toBe(1);expect(tab.state.listens).toBe(1);
    expect(tab.state.writes).toEqual([]);expect(updates).toBe(1);
    expect(siteAppearanceStyle(store.getSnapshot().preference)).toEqual({color:'#eef1f5',image:'none'});
    expect(store.getSnapshot()).toBe(store.getSnapshot());
  });
  it('still applies choices if storage is blocked and reports that they were not saved',()=>{
    const tab=browser(),store=createSiteAppearanceStore(tab.environment);tab.state.deniedRead=true;tab.state.deniedWrite=true;
    expect(()=>store.init()).not.toThrow();expect(store.getSnapshot().preference.mode).toBe('clean');expect(store.getSnapshot().storageAvailable).toBe(false);
    store.choose('clean');expect(tab.state.applied.at(-1)?.mode).toBe('clean');expect(store.getSnapshot()).toMatchObject({storageAvailable:false,announcement:'Clean theme. This browser could not save the preference.'});
    expect(tab.state.writes).toEqual([]);
    tab.state.deniedWrite=false;store.choose('clean');expect(store.getSnapshot().storageAvailable).toBe(true);
  });
  it('synchronizes valid choices and storage clears without writing them back',()=>{
    const tab=browser(),store=createSiteAppearanceStore(tab.environment);store.init();let updates=0;const unsubscribe=store.subscribe(()=>updates++);
    tab.storageEvent('{"v":1,"mode":"winter"}');expect(store.getSnapshot().preference).toEqual({v:1,mode:'winter'});
    expect(store.getSnapshot().announcement).toBe('Theme updated in this browser.');expect(updates).toBe(1);
    tab.storageEvent(null);expect(store.getSnapshot().preference.mode).toBe('clean');expect(tab.state.writes).toEqual([]);
    unsubscribe();tab.storageEvent('{"v":1,"mode":"clean"}');expect(updates).toBe(2);expect(store.getSnapshot().preference.mode).toBe('clean');
  });
  it('disposes the storage listener and reinitializes from the latest stored preference',()=>{
    const tab=browser(),store=createSiteAppearanceStore(tab.environment);store.init();store.dispose();
    tab.storageEvent('{"v":1,"mode":"clean"}');expect(store.getSnapshot().preference.mode).toBe('clean');expect(tab.state.stops).toBe(1);
    store.init();expect(store.getSnapshot().preference.mode).toBe('clean');expect(tab.state.listens).toBe(2);
  });
  it.each([
    '{"v":1,"mode":"autumn"}', '{"v":1,"mode":"pattern","seed":83}', '', 'invalid', 'null', '[]', '{"v":2,"mode":"clean"}', '{"v":1,"mode":"https://example.test/tile"}',
    '{"v":1,"mode":"clean","image":"url(https://example.test)"}', '{"v":1,"mode":"pattern","seed":"1"}',
    '{"v":1,"mode":"pattern","seed":-1}', '{"v":1,"mode":"pattern","seed":1.5}',
    '{"v":1,"mode":"pattern","seed":4294967296}', '{"v":1,"mode":"pattern","seed":1,"css":"red"}',
    ' '.repeat(201),
  ])('uses the original background for malformed or untrusted stored input: %s',value=>{
    expect(parseSiteAppearance(value)).toEqual({v:1,mode:'clean'});
    const tab=browser(value),store=createSiteAppearanceStore(tab.environment);store.init();expect(store.getSnapshot().preference.mode).toBe('clean');
    tab.storageEvent(value);expect(tab.state.applied.at(-1)?.mode).toBe('clean');expect(tab.state.writes).toEqual([]);
  });
  it('renders an accessible footer control group with native buttons and a polite status',()=>{
    const html=renderToStaticMarkup(createElement(BackgroundControls));
    expect(html).toContain('role="group" aria-label="Theme"');expect(html.match(/type="button"/g)).toHaveLength(4);
    expect(html).toContain('aria-pressed="true">Clean');expect(html).not.toContain('New pattern');expect(html).not.toContain('Autumn');
    expect(html).toContain('role="status" aria-live="polite" aria-atomic="true"');
  });
});
