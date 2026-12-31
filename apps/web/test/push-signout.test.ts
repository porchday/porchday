import {afterEach,beforeEach,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({clear:vi.fn(),del:vi.fn()}));
vi.mock('../src/notification-preview-store',()=>({clearPreviewKeys:mocks.clear}));
vi.mock('../src/native-shell',()=>({isNativeShell:()=>false,nativeCall:vi.fn()}));
vi.mock('../src/api',()=>({del:mocks.del,get:vi.fn(),post:vi.fn()}));
import {unsubscribeCurrentPush} from '../src/push';
beforeEach(()=>{vi.useFakeTimers();mocks.clear.mockResolvedValue(undefined);mocks.del.mockResolvedValue(undefined);vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify({id:'test-subscription'}),removeItem:vi.fn()});});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.clearAllMocks();});
function browser(permission:string,getSubscription:()=>Promise<unknown>){const Notification={permission};vi.stubGlobal('Notification',Notification);vi.stubGlobal('window',{Notification});const getRegistration=vi.fn(async()=>({pushManager:{getSubscription}}));vi.stubGlobal('navigator',{serviceWorker:{getRegistration}});return getRegistration;}
it('does not ask Safari for a subscription without permission',async()=>{const registration=browser('default',vi.fn());await unsubscribeCurrentPush();expect(registration).not.toHaveBeenCalled();expect(mocks.clear).toHaveBeenCalledOnce();expect(mocks.del).toHaveBeenCalledWith('/push/subscriptions/test-subscription');expect(localStorage.removeItem).toHaveBeenCalled();});
it('bounds a stalled subscription lookup so logout can continue',async()=>{browser('granted',()=>new Promise(()=>{}));const done=unsubscribeCurrentPush();await vi.advanceTimersByTimeAsync(1501);await done;expect(localStorage.removeItem).toHaveBeenCalled();});
it('unsubscribes promptly when the browser responds',async()=>{const unsubscribe=vi.fn(async()=>true);browser('granted',async()=>({unsubscribe}));await unsubscribeCurrentPush();expect(unsubscribe).toHaveBeenCalledOnce();expect(vi.getTimerCount()).toBe(0);});
