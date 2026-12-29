<script setup lang="ts">
// The password someone signs in with, asked again inside the app; `error` is said next to it.
defineProps<{ label: string, error?: string }>()
const model = defineModel<string>({ required: true })
const id = useId()
</script>

<template>
  <div class="form-control">
    <label class="label" :for="id">{{ label }}</label>
    <input :id="id" v-model="model" type="password" required maxlength="128" autocomplete="current-password" class="input input-sm w-full" :aria-invalid="!!error" :aria-describedby="error ? `${id}-error` : undefined">
    <p v-if="error" :id="`${id}-error`" role="alert" class="text-sm text-error">{{ error }}</p>
  </div>
</template>
