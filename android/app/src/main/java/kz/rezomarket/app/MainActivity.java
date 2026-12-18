package kz.rezomarket.app;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import org.nanohttpd.protocols.http.NanoHTTPD;
import java.io.*;
import java.util.*;
import org.json.*;

public class MainActivity extends Activity {
  private WebView web; private LocalServer server; private StoreDb db;
  @Override public void onCreate(Bundle b){super.onCreate(b); db=new StoreDb(); server=new LocalServer(); try{server.start(NanoHTTPD.SOCKET_READ_TIMEOUT,false);}catch(Exception e){} web=new WebView(this); web.getSettings().setJavaScriptEnabled(true); web.getSettings().setDomStorageEnabled(true); web.setWebChromeClient(new WebChromeClient()); setContentView(web); web.loadUrl("http://127.0.0.1:8765/index.html"); }
  @Override public void onDestroy(){if(server!=null)server.stop(); if(web!=null)web.destroy(); super.onDestroy();}
  class StoreDb extends SQLiteOpenHelper {
    StoreDb(){super(MainActivity.this,"rezomarket-local.db",null,1);}
    public void onCreate(SQLiteDatabase d){
      d.execSQL("CREATE TABLE products(id TEXT PRIMARY KEY,slug TEXT,title TEXT,price INTEGER,sku TEXT,category TEXT,description TEXT,stock INTEGER)");
      d.execSQL("CREATE TABLE orders(id TEXT PRIMARY KEY,payload TEXT,status TEXT,created_at TEXT)");
      d.execSQL("CREATE TABLE cart(session_id TEXT,product_id TEXT,quantity INTEGER,PRIMARY KEY(session_id,product_id))");
      d.execSQL("CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT)");
      String[][] p={{"demo-1","salnik-20x35x7","Сальник 20×35×7","1200","RZ-203507","Сальники","Маслостойкий NBR, стандартный профиль",50},{"demo-2","salnik-25x42x7","Сальник 25×42×7","1450","RZ-254207","Сальники","Усиленная кромка, NBR",35},{"demo-3","bearing-6204","Подшипник 6204","2100","BR-6204","Подшипники","Радиальный однорядный подшипник",20}};
      for(String[] x:p)d.execSQL("INSERT INTO products VALUES(?,?,?,?,?,?,?,?)",x);
      d.execSQL("INSERT INTO settings VALUES('store_name','Rezo Market')");
    }
    public void onUpgrade(SQLiteDatabase d,int a,int n){}
  }
  class LocalServer extends NanoHTTPD {
    LocalServer(){super("127.0.0.1",8765);}
    @Override public Response serve(IHTTPSession s){
      String path=s.getUri(), method=s.getMethod().name(); Map<String,String> files=new HashMap<>();
      try {
        if(path.startsWith("/api/")) return api(s,files);
        String asset=path.equals("/")?"index.html":path.substring(1);
        InputStream in=getAssets().open(asset); ByteArrayOutputStream out=new ByteArrayOutputStream(); byte[] buf=new byte[8192]; int n; while((n=in.read(buf))>0)out.write(buf,0,n);
        String mime=asset.endsWith(".css")?"text/css":asset.endsWith(".js")?"application/javascript":asset.endsWith(".svg")?"image/svg+xml":asset.endsWith(".png")?"image/png":asset.endsWith(".jpg")||asset.endsWith(".jpeg")?"image/jpeg":"text/html";
        return newFixedLengthResponse(Response.Status.OK,mime,new ByteArrayInputStream(out.toByteArray()),out.size());
      } catch(Exception e){return newFixedLengthResponse(Response.Status.NOT_FOUND,"text/plain", "Not found: "+path);}
    }
    JSONObject body(IHTTPSession s,Map<String,String> f)throws Exception{s.parseBody(f);String raw=f.get("postData");return raw==null?new JSONObject():new JSONObject(raw);}
    JSONArray rows(String sql,String[] args)throws Exception{Cursor c=db.getReadableDatabase().rawQuery(sql,args);JSONArray a=new JSONArray();while(c.moveToNext()){JSONObject o=new JSONObject();for(int i=0;i<c.getColumnCount();i++)o.put(c.getColumnName(i),c.getString(i));a.put(o);}c.close();return a;}
    Response json(Object o){return newFixedLengthResponse(Response.Status.OK,"application/json; charset=utf-8",o.toString());}
    Response api(IHTTPSession s,Map<String,String> f)throws Exception{
      String p=s.getUri(),m=s.getMethod().name(); SQLiteDatabase d=db.getWritableDatabase();
      if(p.equals("/api/health"))return json(new JSONObject().put("ok",true).put("mode","offline"));
      if(p.equals("/api/shop/categories")||p.equals("/api/shop/filters"))return json(new JSONObject().put("categories",new JSONArray().put(new JSONObject().put("name","Сальники").put("slug","salniki")).put(new JSONObject().put("name","Подшипники").put("slug","podshipniki"))));
      if(p.equals("/api/shop/settings"))return json(new JSONObject().put("storeName","Rezo Market").put("currency","KZT").put("offline",true));
      if(p.equals("/api/shop/products")||p.equals("/api/shop/search"))return json(new JSONObject().put("products",rows("SELECT * FROM products ORDER BY title",new String[]{})).put("total",3));
      if(p.startsWith("/api/shop/products/")){String slug=p.substring(p.lastIndexOf('/')+1);JSONArray a=rows("SELECT * FROM products WHERE slug=?",new String[]{slug});return json(a.length()>0?a.getJSONObject(0):new JSONObject());}
      if(p.equals("/api/shop/cart")&&m.equals("POST")){JSONObject b=body(s,f);return json(new JSONObject().put("sessionId",b.optString("sessionId")).put("items",new JSONArray()));}
      if(p.startsWith("/api/shop/cart/")){String id=p.substring(p.lastIndexOf('/')+1);return json(new JSONObject().put("sessionId",id).put("items",new JSONArray()));}
      if(p.equals("/api/shop/orders")&&m.equals("POST")){JSONObject b=body(s,f);String id="LOCAL-"+System.currentTimeMillis();d.execSQL("INSERT INTO orders VALUES(?,?,?,datetime('now'))",new Object[]{id,b.toString(),"new"});return json(new JSONObject().put("id",id).put("status","new").put("customerAccessToken","local-preview-token"));}
      if(p.equals("/api/shop/checkout/quote"))return json(new JSONObject().put("items",new JSONArray()).put("total",0).put("currency","KZT"));
      if(p.equals("/api/admin/shop/session"))return json(new JSONObject().put("authenticated",true).put("mode","offline-demo").put("role","admin"));
      if(p.startsWith("/api/admin/shop/"))return json(new JSONObject().put("items",new JSONArray()).put("orders",new JSONArray()).put("customers",new JSONArray()).put("settings",new JSONObject().put("store_name","Rezo Market")).put("offline",true));
      return newFixedLengthResponse(Response.Status.NOT_FOUND,"application/json","{\"message\":\"Endpoint is not implemented in offline preview\"}");
    }
  }
}
