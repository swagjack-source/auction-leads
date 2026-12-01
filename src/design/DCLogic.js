// Minimal base class for the design's view logic. setState is wired to a
// React re-render by DesignApp.
export class DCLogic {
  constructor(props) { this.props = props || {}; this.state = {} }
  setState(patch) {
    const next = typeof patch === 'function' ? patch(this.state) : patch
    this.state = { ...this.state, ...next }
    this._onChange?.()
  }
}
