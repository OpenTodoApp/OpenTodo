// The one rule for a person's picture that every face needs (person-pictures D1); the
// redrawing that makes one is in personPictures.ts, loaded only when a picture is chosen.

/** True for a value the server takes as a picture (checkPersonPicture in internal/sync/persons.go). */
export const isPictureURL = (v: string | undefined): v is string => !!v && /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(v)
