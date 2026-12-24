import { getDeployStore } from '@netlify/blobs';
import preview from '../../lib/netlify-preview.cjs';

export const config = { path: '/api/*' };
export default preview.createNetlifyPreview(() => getDeployStore('cyberfest-preview'));
