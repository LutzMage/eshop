import { existsSync } from 'node:fs';

export interface ShopInputs {
  readonly paymentsProviderApiUrl: string;
  readonly paymentsProviderPublicKey: string;
  readonly lambdaCode: string;
  readonly webBuild: string;
}

/** What YunoShop needs at synth time; fails naming every missing piece and how to get it. */
export function readShopInputs(
  context: (key: string) => unknown,
  folders: { lambdaCode: string; webBuild: string },
): ShopInputs {
  const url = context('paymentsProviderApiUrl');
  const publicKey = context('paymentsProviderPublicKey');
  const problems: string[] = [];
  if (typeof url !== 'string' || !URL.canParse(url) || new URL(url).protocol !== 'https:') {
    problems.push(
      'context paymentsProviderApiUrl must be an https URL (-c paymentsProviderApiUrl=https://…)',
    );
  }
  if (typeof publicKey !== 'string' || !publicKey.startsWith('pub_')) {
    problems.push(
      'context paymentsProviderPublicKey must be a public key (-c paymentsProviderPublicKey=pub_…)',
    );
  }
  const builds = [
    [folders.lambdaCode, 'npm run build -w apps/api && npm run bundle -w apps/api'],
    [folders.webBuild, 'npm run build -w apps/web'],
  ];
  for (const [folder, command] of builds) {
    if (!existsSync(folder)) problems.push(`${folder} is missing: run ${command}`);
  }
  if (problems.length > 0) throw new Error(`Cannot synthesize YunoShop: ${problems.join('; ')}`);
  return {
    paymentsProviderApiUrl: url as string,
    paymentsProviderPublicKey: publicKey as string,
    ...folders,
  };
}
