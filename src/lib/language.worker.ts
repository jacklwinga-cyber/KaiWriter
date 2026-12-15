/** The persistent background language worker: spelling, grammar and style checks off the main thread. */
import { handleLanguageRequest, type LanguageRequest } from './languageService';
self.onmessage = (event: MessageEvent<LanguageRequest>) => {
  void handleLanguageRequest(event.data, (reply) => self.postMessage(reply));
};
