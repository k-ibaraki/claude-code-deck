import { type KeyDownEvent, SingletonAction, type WillAppearEvent } from "@elgato/streamdeck";

export interface KeyHandlers {
  onAppear: () => Promise<void>;
  onPress: (ev: KeyDownEvent) => Promise<void>;
}

/** 画像を 1 枚表示するキー。同じ画像を送り直さないこと以外は、中身に関わらない。 */
export class ImageKey extends SingletonAction {
  override readonly manifestId: string;
  readonly #handlers: KeyHandlers;
  readonly #sent = new Map<string, string>();

  constructor(manifestId: string, handlers: KeyHandlers) {
    super();
    this.manifestId = manifestId;
    this.#handlers = handlers;
  }

  /** 今見えているページに、このキーが置かれているか */
  get visible(): boolean {
    return [...this.actions].length > 0;
  }

  async show(svg: string): Promise<void> {
    await Promise.all(
      [...this.actions].map(async (action) => {
        if (!action.isKey() || this.#sent.get(action.id) === svg) return;
        this.#sent.set(action.id, svg);
        await action.setImage(`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`);
      }),
    );
  }

  override async onWillAppear(ev: WillAppearEvent): Promise<void> {
    this.#sent.delete(ev.action.id);
    await this.#handlers.onAppear();
  }

  override async onKeyDown(ev: KeyDownEvent): Promise<void> {
    await this.#handlers.onPress(ev);
  }
}
