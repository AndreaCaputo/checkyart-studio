/** English dictionary. Typed against Italian, so a missing key fails tsc. */
import type { it } from './it'
import { en as common } from './dict/common'
import { en as app } from './dict/app'
import { en as dashboard } from './dict/dashboard'
import { en as analysis } from './dict/analysis'
import { en as commissions } from './dict/commissions'
import { en as clients } from './dict/clients'
import { en as catalog } from './dict/catalog'
import { en as templates } from './dict/templates'
import { en as slicer } from './dict/slicer'
import { en as exportDict } from './dict/export'
import { en as preview } from './dict/preview'
import { en as toolbox } from './dict/toolbox'
import { en as portfolio } from './dict/portfolio'
import { en as site } from './dict/site'
import { en as showcase } from './dict/showcase'
import { en as settings } from './dict/settings'
import { en as data } from './dict/data'

export const en: Record<keyof typeof it, string> = {
  ...common,
  ...app,
  ...dashboard,
  ...analysis,
  ...commissions,
  ...clients,
  ...catalog,
  ...templates,
  ...slicer,
  ...exportDict,
  ...preview,
  ...toolbox,
  ...portfolio,
  ...site,
  ...showcase,
  ...settings,
  ...data,
}
