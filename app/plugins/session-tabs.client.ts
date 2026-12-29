export default defineNuxtPlugin(() => {
  const me = useMe()
  onSessionChanged(() => { if (me.value) location.reload() })
})
