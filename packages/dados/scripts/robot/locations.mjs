/** Diz se o endereço está em um dos locais: protocolo, domínio, porta e pasta precisam ser os esperados. */
export function isInsideLocations(url, locations) {
  if (!URL.canParse(url)) {
    return false;
  }
  const { origin, hostname, pathname, username, password } = new URL(url);
  return locations.some(
    ({ host, path }) =>
      origin === `https://${host}` &&
      hostname === host &&
      pathname.startsWith(path) &&
      username === "" &&
      password === "",
  );
}
