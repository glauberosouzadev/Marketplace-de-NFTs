import { renderToStaticMarkup } from 'react-dom/server'
import { useForm } from 'react-hook-form'
import { describe, expect, it } from 'vitest'
import { Form, FormControl, FormField, FormItem, FormMessage } from './form'

function Harness({ error }: { error: boolean }) {
  const form = useForm<{ email: string }>({ defaultValues: { email: '' } })
  if (error) form.setError('email', { message: 'E-mail inválido' })
  return (
    <Form {...form}>
      <FormField
        control={form.control}
        name="email"
        render={({ field }) => (
          <FormItem>
            <FormControl>
              <input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </Form>
  )
}

describe('FormControl aria-describedby', () => {
  it('sem erro, não aponta para id algum', () => {
    const html = renderToStaticMarkup(<Harness error={false} />)
    expect(html).not.toContain('aria-describedby')
  })

  it('com erro, aponta para o id da mensagem renderizada', () => {
    const html = renderToStaticMarkup(<Harness error />)
    const id = /aria-describedby="([^"]+)"/.exec(html)?.[1]
    expect(id).toBeTruthy()
    expect(html).toContain(`id="${id}"`)
    expect(html).toContain('aria-invalid="true"')
  })
})
