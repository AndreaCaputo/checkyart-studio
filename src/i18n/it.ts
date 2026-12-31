/** Italian dictionary (default). Merged from per-module files in ./dict. */
import { it as common } from './dict/common'
import { it as app } from './dict/app'
import { it as dashboard } from './dict/dashboard'
import { it as analysis } from './dict/analysis'
import { it as commissions } from './dict/commissions'
import { it as clients } from './dict/clients'
import { it as catalog } from './dict/catalog'
import { it as templates } from './dict/templates'
import { it as slicer } from './dict/slicer'
import { it as exportDict } from './dict/export'
import { it as preview } from './dict/preview'
import { it as toolbox } from './dict/toolbox'
import { it as portfolio } from './dict/portfolio'
import { it as site } from './dict/site'
import { it as showcase } from './dict/showcase'
import { it as settings } from './dict/settings'
import { it as data } from './dict/data'

export const it = {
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
