/** Is there a comment in this XML? The same text inside a script or a query (CDATA) is not one. */
export function hasXmlComments(xml: string): boolean {
  return /<!--/.test(xml.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, ''));
}
