export async function saveSettingsAs(config,host=window) {
  const text=JSON.stringify({version:1,config},null,2);
  if(typeof host.showSaveFilePicker==='function') {
    let handle;
    try {
      handle=await host.showSaveFilePicker({suggestedName:'skadis-project.json',types:[{description:'Skadis Canvas settings',accept:{'application/json':['.json']}}]});
    } catch(error) {
      if(error.name==='AbortError')return 'cancelled';
      // Embedded browsers may expose the picker but never present its dialog.
      // Allow a repeat save to use the ordinary download path in that case.
      if(!/file picker already active/i.test(error.message)&&error.name!=='NotSupportedError')throw error;
    }
    if(handle){
      const writable=await handle.createWritable();
      await writable.write(text);
      await writable.close();
      return 'saved';
    }
  }
  const url=host.URL.createObjectURL(new Blob([text],{type:'application/json'}));
  const a=host.document.createElement('a');a.href=url;a.download='skadis-project.json';a.click();
  host.setTimeout(()=>host.URL.revokeObjectURL(url),30000);
  return 'download';
}
