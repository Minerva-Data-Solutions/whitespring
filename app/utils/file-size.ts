/** A file's size for a person: «12 KB», «3.4 MB». */
export const fileSize = (n: number) => (n < 1024 * 1024 ? `${Math.ceil(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)
