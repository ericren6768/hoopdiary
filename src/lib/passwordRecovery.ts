export interface PasswordRecoveryParams {
  code: string | null
  tokenHash: string | null
  type: string | null
  accessToken: string | null
  refreshToken: string | null
}

export function getPasswordRecoveryParams(url: string): PasswordRecoveryParams {
  const parsed = new URL(url)
  const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''))

  return {
    code: parsed.searchParams.get('code'),
    tokenHash: parsed.searchParams.get('token_hash'),
    type: parsed.searchParams.get('type') ?? hashParams.get('type'),
    accessToken: parsed.searchParams.get('access_token') ?? hashParams.get('access_token'),
    refreshToken: parsed.searchParams.get('refresh_token') ?? hashParams.get('refresh_token'),
  }
}
