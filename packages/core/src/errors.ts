export type CoreErrorCode =
  | "XML_TOO_LARGE"
  | "XML_DTD_FORBIDDEN"
  | "XML_ENTITY_FORBIDDEN"
  | "XML_MAX_DEPTH"
  | "XML_MAX_NODES"
  | "XML_MAX_ATTRIBUTES"
  | "XML_INVALID_CONTROL_CHAR"
  | "XML_MALFORMED"
  | "XML_NOT_NFE"
  | "XML_NOT_NFSE"
  | "XML_UNSUPPORTED_MODEL"
  | "XML_DUPLICATE_TAG"
  | "XML_MISSING_REQUIRED_TAG"
  | "XML_INVALID_NUMBER";

export class CoreError extends Error {
  readonly code: CoreErrorCode;

  constructor(code: CoreErrorCode, message: string) {
    super(message);
    this.name = "CoreError";
    this.code = code;
  }
}

export class XmlSecurityError extends CoreError {
  constructor(code: CoreErrorCode, message: string) {
    super(code, message);
    this.name = "XmlSecurityError";
  }
}

export class XmlParseError extends CoreError {
  constructor(code: CoreErrorCode, message: string) {
    super(code, message);
    this.name = "XmlParseError";
  }
}
