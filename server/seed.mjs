import { reset } from './storage.mjs'

try {
  await reset()
  console.log('Каталог восстановлен, история заявок очищена.')
} catch (error) {
  console.error(error)
  process.exitCode = 1
}
