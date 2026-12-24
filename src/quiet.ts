// Zod tests whether it may build code from text. The page forbids that, and the refused test shows up as a console error. This skips the test.
// Must be imported before anything that uses Zod.
import { config } from 'zod';
config({ jitless: true });
