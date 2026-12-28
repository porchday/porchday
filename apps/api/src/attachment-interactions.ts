import type {Hono} from 'hono';
import type {Env,Variables} from './types';
import {registerConversationInteractions,type ConversationDependencies} from './conversation-interactions';
export function registerAttachmentInteractionRoutes(app:Hono<{Bindings:Env;Variables:Variables}>,deps:ConversationDependencies){registerConversationInteractions(app,deps,true);}
