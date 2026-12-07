import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';
import react from '@vitejs/plugin-react';

test('top bar shows the signed-in Google avatar, with initials when no picture is stored', async () => {
  const vite = await createServer({configFile:false,plugins:[react()],server:{middlewareMode:true},appType:'custom'});
  try {
    const {default:Topbar} = await vite.ssrLoadModule('/src/components/Topbar.jsx');
    const render = user => renderToStaticMarkup(createElement(Topbar,{user,page:'maintenance',onLogout:()=>{},onMenu:()=>{}}));
    const withPicture = render({name:'Thuận Phú',role:'ADMIN',avatarUrl:'https://lh3.googleusercontent.com/a/avatar-photo'});
    assert.match(withPicture, /<img src="https:\/\/lh3\.googleusercontent\.com\/a\/avatar-photo" alt="" referrerPolicy="no-referrer"/);
    assert.match(withPicture, /Thuận Phú/);
    const withoutPicture = render({name:'Thuận Phú',role:'ADMIN',avatarUrl:null});
    assert.match(withoutPicture, /class="avatar" aria-hidden="true">T<\/div>/);
    assert.doesNotMatch(withoutPicture, /<img/);
  } finally {
    await vite.close();
  }
});
