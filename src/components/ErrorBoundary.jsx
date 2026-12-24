import { Component } from 'react';
/** Um registro defeituoso não pode deixar o programa inteiro em branco. */
export default class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return <div className="section-box" role="alert">
      <h3>Não foi possível mostrar esta página</h3>
      <p>Seus dados não foram apagados. Abra outra página pelo menu, faça um backup e tente de novo.</p>
      <p><small>Detalhe técnico: {String(error?.message || error)}</small></p>
      <button type="button" className="btn-save" onClick={() => this.setState({ error: null })}>Tentar novamente</button>
    </div>;
  }
}
