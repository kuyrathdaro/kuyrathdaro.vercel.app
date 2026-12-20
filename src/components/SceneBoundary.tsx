import { Component, type ReactNode } from 'react'

type Props = { children: ReactNode; onError: () => void }

/** If the 3D fails for any reason, drop it and leave the still image and HTML in place. */
export class SceneBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onError()
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}
