import {test,expect} from '@playwright/test'
test('Från stationen till ett valfritt larm',async({page,baseURL},info)=>{
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{
    const url=new URL(r.url())
    if(/^https?:$/.test(url.protocol)&&url.origin!==new URL(baseURL!).origin)errors.push(url.origin)
  })
  await page.goto('/')
  const press=async (name:RegExp)=>{
    const button=page.getByRole('button',{name}).first()
    if(info.project.use.hasTouch)await button.tap()
    else await button.click()
  }
  await expect(page.getByText('Solstads polisstation',{exact:true})).toBeVisible({timeout:30000})
  await press(/^Fri patrull$/i)
  await press(/^Radio$/i)
  await press(/Prova ett larm/i)
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByText(/POLISRADIO ·/i)).toBeVisible()
  await press(/^Avstå$/i)
  await expect(page.getByText('82%',{exact:true})).toBeVisible()
  await expect(page.getByText('90%',{exact:true})).toBeVisible()
  await press(/^Gå ur$/i)
  await expect(page.getByText('Till fots',{exact:true})).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  expect(errors).toEqual([])
})
