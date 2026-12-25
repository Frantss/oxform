import { createParts } from '@oxform/solid/v2';
import { login } from './login.ts';

if (!createParts(login).Root) throw new Error('Missing form root');
