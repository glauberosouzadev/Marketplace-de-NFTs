/**
 * Fechar o modal sem autenticar sempre volta ao Início: o `redirect` costuma ser uma rota privada,
 * que mandaria de volta ao login (laço). O `redirect` só vale após autenticar.
 */
export const CLOSE_DESTINATION = '/'
