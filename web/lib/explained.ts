/** An error whose text is meant for the person. The routes translate it and send it to the app. */
export class Explained extends Error {
  readonly detail: string;

  constructor(text: string, detail = '') {
    super(text);
    this.detail = detail;
  }
}
