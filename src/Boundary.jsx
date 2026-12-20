import React from 'react';

// A render error used to paint the screen white and say nothing, which leaves
// a user staring at a blank page and a mentor with nothing to report. This
// catches it, shows what broke, and leaves the rest of the portal usable.
export default class Boundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { err: null };
  }

  static getDerivedStateFromError(err) {
    return { err };
  }

  componentDidCatch(err, info) {
    // Kept in the console as well, so the stack is there if someone looks.
    console.error('[portal] render error', err, info?.componentStack);
  }

  render() {
    if (!this.state.err) return this.props.children;
    const msg = String(this.state.err?.message || this.state.err);
    return (
      <div className="empty">
        <div className="big serif">{this.props.label || 'This screen hit an error'}</div>
        <p>Nothing was lost — your session is saved. Send this line over and it can be fixed:</p>
        <code className="boundary__msg">{msg}</code>
        <button className="btn ghost" style={{ width: 'auto', marginTop: 14 }}
          onClick={() => this.setState({ err: null })}>Try again</button>
      </div>
    );
  }
}
