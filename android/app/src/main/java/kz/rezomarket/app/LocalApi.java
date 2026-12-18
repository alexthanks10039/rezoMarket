package kz.rezomarket.app;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import android.util.Base64;
import fi.iki.elonen.NanoHTTPD;
import org.json.*;
import java.io.*;
import java.net.URLDecoder;
import java.util.*;

final class LocalApi extends NanoHTTPD {
  private final Db db;
  private final Context context;
  LocalApi(Context context) { super("127.0.0.1", 8765); this.context=context; db = new Db(context); }

  static final class Db extends SQLiteOpenHelper {
    Db(Context c) { super(c, "rezomarket-local-v3.db", null, 3); }
    public void onCreate(SQLiteDatabase d) {
      d.execSQL("CREATE TABLE records (type TEXT NOT NULL,id TEXT NOT NULL,json TEXT NOT NULL,created TEXT DEFAULT CURRENT_TIMESTAMP,updated TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(type,id))");
      d.execSQL("CREATE TABLE carts (session TEXT NOT NULL,product TEXT NOT NULL,qty INTEGER NOT NULL,PRIMARY KEY(session,product))");
      d.execSQL("CREATE TABLE media (id TEXT PRIMARY KEY,filename TEXT,mime TEXT,data TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP)");
      d.execSQL("CREATE TABLE events (id TEXT PRIMARY KEY,json TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP)");
      d.execSQL("CREATE TABLE outbox (id TEXT PRIMARY KEY,type TEXT,json TEXT,status TEXT DEFAULT 'pending',created TEXT DEFAULT CURRENT_TIMESTAMP)");
      seed(d);
    }
    public void onUpgrade(SQLiteDatabase d,int oldV,int newV) {
      if(oldV<2) d.execSQL("CREATE TABLE IF NOT EXISTS outbox (id TEXT PRIMARY KEY,type TEXT,json TEXT,status TEXT DEFAULT 'pending',created TEXT DEFAULT CURRENT_TIMESTAMP)");
    }
    void seed(SQLiteDatabase d) {
      put(d,"settings","store",obj("store_name","REZO MARKET","company_name","REZO MARKET","currency","KZT","phone","+7","working_hours","Ежедневно","offline_mode",true));
      String[][] cats={{"seals","Сальники","salniki"},{"bearings","Подшипники","podshipniki"},{"home","Дом и уход","dom-i-uhod"}};
      for(String[] c:cats) put(d,"categories",c[0],obj("id",c[0],"title",c[1],"slug",c[2],"description","","image","","sortOrder",0,"isActive",true));
      String[][] ps={
        {"p1","salnik-20x35x7","Сальник 20×35×7","1200","RZ-203507","seals","Маслостойкий NBR, стандартный профиль"},
        {"p2","salnik-25x42x7","Сальник 25×42×7","1450","RZ-254207","seals","Усиленная рабочая кромка"},
        {"p3","salnik-30x47x7","Сальник 30×47×7","1650","RZ-304707","seals","Для вращающихся валов"},
        {"p4","bearing-6204","Подшипник 6204","2100","BR-6204","bearings","Радиальный однорядный подшипник"},
        {"p5","bearing-6205","Подшипник 6205","2350","BR-6205","bearings","Радиальный однорядный подшипник"}
      };
      for(String[] p:ps) {
        JSONObject x=obj("id",p[0],"slug",p[1],"title",p[2],"price",Integer.parseInt(p[3]),"sku",p[4],"categoryId",p[5],"description",p[6],"brand","REZO","productType","spare_part","unit","шт","images",new JSONArray(),"compatibility",new JSONArray(),"tags",new JSONArray(),"analogs",new JSONArray(),"specs",new JSONObject(),"publicationStatus","published","isActive",true,"isDemo",false,"stockQty",10,"category",obj("id",p[5],"title",p[5].equals("seals")?"Сальники":"Подшипники","slug",p[5].equals("seals")?"salniki":"podshipniki"));
        put(d,"products",p[0],x);
      }
      put(d,"channels","website",obj("id","website","title","Сайт","is_active",true,"settings",new JSONObject()));
      put(d,"channels","kaspi",obj("id","kaspi","title","Kaspi","is_active",true,"settings",new JSONObject()));
      put(d,"channels","halyk",obj("id","halyk","title","Halyk","is_active",false,"settings",new JSONObject()));
      put(d,"channels","forte",obj("id","forte","title","Forte","is_active",false,"settings",new JSONObject()));
    }
    static JSONObject obj(Object... a) { JSONObject o=new JSONObject(); try{for(int i=0;i<a.length;i+=2)o.put(String.valueOf(a[i]),a[i+1]);}catch(Exception ignored){} return o; }
    static void put(SQLiteDatabase d,String t,String id,JSONObject o) {
      ContentValues v=new ContentValues();v.put("type",t);v.put("id",id);v.put("json",o.toString());v.put("updated","datetime('now')");
      d.insertWithOnConflict("records",null,v,SQLiteDatabase.CONFLICT_REPLACE);
    }
  }

  static JSONObject obj(Object... a){return Db.obj(a);}
  static String id(){return UUID.randomUUID().toString();}
  static JSONObject parse(String s){try{return new JSONObject(s);}catch(Exception e){return new JSONObject();}}
  static String dec(String s){try{return URLDecoder.decode(s,"UTF-8");}catch(Exception e){return s;}}
  static String encPath(String s){return dec(s);}
  static JSONObject readBody(IHTTPSession s,Map<String,String> files) {
    try{s.parseBody(files);String raw=files.get("postData");return raw==null?new JSONObject():new JSONObject(raw);}catch(Exception e){return new JSONObject();}
  }
  static JSONObject merge(JSONObject a,JSONObject b){JSONObject o=parse(a==null?"{}":a.toString());if(b==null)return o;Iterator<String> it=b.keys();while(it.hasNext()){String k=it.next();try{o.put(k,b.get(k));}catch(Exception ignored){}}return o;}
  static String str(JSONObject o,String k,String def){return o==null?def:o.optString(k,def);}
  static int integer(JSONObject o,String k,int def){return o==null?def:o.optInt(k,def);}
  static int intParam(Map<String,String> q,String k,int def){try{return Integer.parseInt(q.getOrDefault(k,String.valueOf(def)));}catch(Exception e){return def;}}
  static JSONArray arr(JSONObject o,String k){JSONArray a=o==null?null:o.optJSONArray(k);return a==null?new JSONArray():a;}
  static JSONObject record(SQLiteDatabase d,String type,String id){
    Cursor c=d.rawQuery("SELECT json FROM records WHERE type=? AND id=?",new String[]{type,id});
    JSONObject o=null;if(c.moveToFirst())o=parse(c.getString(0));c.close();return o;
  }
  static JSONArray all(SQLiteDatabase d,String type){
    Cursor c=d.rawQuery("SELECT json FROM records WHERE type=? ORDER BY created DESC",new String[]{type});JSONArray a=new JSONArray();
    while(c.moveToNext())a.put(parse(c.getString(0)));c.close();return a;
  }
  static JSONObject wrap(String key,JSONArray a){return obj(key,a,"total",a.length());}
  static JSONObject itemWrap(String key,JSONObject a){return obj(key,a);}
  static void save(SQLiteDatabase d,String type,JSONObject o){String id=str(o,"id",id());try{o.put("id",id);}catch(Exception ignored){}Db.put(d,type,id,o);}
  static JSONObject normalizeProduct(SQLiteDatabase d,JSONObject source,String rid)throws Exception{
    JSONObject x=merge(source,obj("id",rid));
    String cid=x.optString("categoryId","");JSONObject category=record(d,"categories",cid);if(category!=null)x.put("category",obj("id",cid,"title",category.optString("title"),"slug",category.optString("slug")));
    JSONArray listings=x.optJSONArray("channelListings");if(listings!=null){for(int i=0;i<listings.length();i++){JSONObject ch=listings.optJSONObject(i);if(ch!=null&&"website".equals(ch.optString("channelId"))){if(!ch.optString("price","").trim().isEmpty())x.put("price",parseMoney(ch.optString("price","0")));if(!ch.optString("stockQty","").trim().isEmpty())x.put("stockQty",parseMoney(ch.optString("stockQty","0")));break;}}}
    if(!x.has("price"))x.put("price",0);if(!x.has("stockQty"))x.put("stockQty",0);return x;
  }
  static int parseMoney(String s){try{return (int)Math.round(Double.parseDouble(s.replace(" ","").replace(",", ".")));}catch(Exception e){return 0;}}
  static void history(SQLiteDatabase d,String type,String id,String action,String title){
    save(d,"history",obj("id",id(),"entity_type",type,"entity_id",id,"action",action,"title",title,"created_at",new Date().toString()));
  }
  static JSONArray filtered(SQLiteDatabase d,String type,String q,String field){
    JSONArray src=all(d,type),out=new JSONArray();for(int i=0;i<src.length();i++){JSONObject o=src.optJSONObject(i);if(o==null)continue;String v=str(o,field,"");if(q.isEmpty()||v.toLowerCase().contains(q.toLowerCase()))out.put(o);}return out;
  }
  Response json(Object o){return newFixedLengthResponse(Response.Status.OK,"application/json; charset=utf-8",o.toString());}
  Response error(int code,String msg){Response.Status st=code==401?Response.Status.UNAUTHORIZED:code==404?Response.Status.NOT_FOUND:Response.Status.BAD_REQUEST;return newFixedLengthResponse(st,"application/json; charset=utf-8",obj("success",false,"message",msg).toString());}
  @Override public Response serve(IHTTPSession s){
    String path=s.getUri(),method=s.getMethod().name();Map<String,String> q=s.getParms(),files=new HashMap<>();
    JSONObject b=(method.equals("GET")||method.equals("HEAD"))?new JSONObject():readBody(s,files);SQLiteDatabase d=db.getWritableDatabase();
    try{
      if(!path.startsWith("/api/"))return staticAsset(path);
      if(path.equals("/api/health"))return json(obj("ok",true,"mode","offline","database","sqlite"));
      if(path.startsWith("/api/shop/media/")){String mid=path.substring(path.lastIndexOf('/')+1);Cursor c=d.rawQuery("SELECT mime,data FROM media WHERE id=?",new String[]{mid});if(!c.moveToFirst()){c.close();return error(404,"Медиа не найдено");}String mime=c.getString(0),data=c.getString(1);c.close();return newFixedLengthResponse(Response.Status.OK,mime,new ByteArrayInputStream(Base64.decode(data,Base64.DEFAULT)),Base64.decode(data,Base64.DEFAULT).length);}
      if(path.startsWith("/api/admin/"))return admin(s,path,method,q,b,d);
      return shop(s,path,method,q,b,d);
    }catch(Exception e){return error(400,e.getMessage()==null?"Ошибка локального API":e.getMessage());}
  }

  Response staticAsset(String path) {
    String asset=path.equals("/")?"index.html":path.substring(1);
    try {
      InputStream in=context.getAssets().open(asset);ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buf=new byte[8192];int n;
      while((n=in.read(buf))>0)out.write(buf,0,n);in.close();byte[] data=out.toByteArray();
      String mime="application/octet-stream";
      if(asset.endsWith(".html"))mime="text/html; charset=utf-8";
      else if(asset.endsWith(".css"))mime="text/css; charset=utf-8";
      else if(asset.endsWith(".js")||asset.endsWith(".mjs"))mime="application/javascript; charset=utf-8";
      else if(asset.endsWith(".json"))mime="application/json; charset=utf-8";
      else if(asset.endsWith(".svg"))mime="image/svg+xml";
      else if(asset.endsWith(".png"))mime="image/png";
      else if(asset.endsWith(".jpg")||asset.endsWith(".jpeg"))mime="image/jpeg";
      else if(asset.endsWith(".webp"))mime="image/webp";
      else if(asset.endsWith(".gif"))mime="image/gif";
      else if(asset.endsWith(".woff2"))mime="font/woff2";
      else if(asset.endsWith(".woff"))mime="font/woff";
      else if(asset.endsWith(".ttf"))mime="font/ttf";
      return newFixedLengthResponse(Response.Status.OK,mime,new ByteArrayInputStream(data),data.length);
    } catch(Exception e) {
      if(!asset.contains("."))return staticAsset("/");
      return newFixedLengthResponse(Response.Status.NOT_FOUND,"text/plain; charset=utf-8","Asset not found: "+asset);
    }
  }

  Response shop(IHTTPSession s,String p,String m,Map<String,String> q,JSONObject b,SQLiteDatabase d)throws Exception{
    if(p.equals("/api/shop/categories")){JSONArray a=all(d,"categories"),out=new JSONArray();for(int i=0;i<a.length();i++){JSONObject c=a.getJSONObject(i);c.put("productsCount",countProducts(d,c.optString("id")));if(c.optBoolean("isActive",true))out.put(c);}return json(wrap("items",out));}
    if(p.equals("/api/shop/filters"))return json(obj("brands",new JSONArray().put("REZO"),"categories",all(d,"categories"),"productTypes",new JSONArray().put("spare_part")));
    if(p.startsWith("/api/shop/categories/")){String slug=encPath(p.substring(p.lastIndexOf('/')+1));JSONArray cats=all(d,"categories");for(int i=0;i<cats.length();i++){JSONObject c=cats.getJSONObject(i);if(slug.equals(c.optString("slug")))return json(itemWrap("category",c));}return error(404,"Категория не найдена");}
    if(p.equals("/api/shop/products")||p.equals("/api/shop/search")){
      JSONArray src=all(d,"products"),out=new JSONArray();String search=q.getOrDefault("search",q.getOrDefault("q","")).toLowerCase(),cat=q.getOrDefault("category",""),brand=q.getOrDefault("brand","");int page=Math.max(1,intParam(q,"page",1)),limit=Math.max(1,Math.min(300,intParam(q,"limit",100)));
      for(int i=0;i<src.length();i++){JSONObject x=src.getJSONObject(i);if(!x.optBoolean("isActive",true)||!"published".equals(x.optString("publicationStatus","published")))continue;
        if(!search.isEmpty()&&!(str(x,"title","")+" "+str(x,"sku","")+" "+str(x,"description","")+" "+str(x,"brand","")).toLowerCase().contains(search))continue;
        JSONObject category=x.optJSONObject("category");String categorySlug=category==null?"":category.optString("slug");if(!cat.isEmpty()&&!cat.equals(x.optString("categoryId"))&&!cat.equals(categorySlug))continue;
        if(!brand.isEmpty()&&!brand.equalsIgnoreCase(x.optString("brand")))continue;out.put(x);
      }
      int total=out.length();JSONArray pageItems=new JSONArray();for(int i=(page-1)*limit;i<Math.min(total,page*limit);i++)pageItems.put(out.get(i));
      return json(obj("items",pageItems,"total",total,"page",page,"limit",limit,"pages",(total+limit-1)/limit));
    }
    if(p.startsWith("/api/shop/products/")){String slug=encPath(p.substring(p.lastIndexOf('/')+1));JSONArray a=all(d,"products");for(int i=0;i<a.length();i++){JSONObject x=a.getJSONObject(i);if(slug.equals(x.optString("slug"))||slug.equals(x.optString("id")))return json(itemWrap("product",x));}return error(404,"Товар не найден");}
    if(p.startsWith("/api/shop/pages/")){String slug=encPath(p.substring(p.lastIndexOf('/')+1));JSONArray a=all(d,"pages");for(int i=0;i<a.length();i++){JSONObject x=a.getJSONObject(i);if(slug.equals(x.optString("slug"))&&"published".equals(x.optString("status","published")))return json(itemWrap("page",x));}return error(404,"Страница не найдена");}
    if(p.equals("/api/shop/settings")){JSONObject x=record(d,"settings","store");return json(obj("settings",x==null?new JSONObject():x));}
    if(p.equals("/api/shop/cart")&&m.equals("POST")){String sid=str(b,"sessionId",id());return cart(d,sid);}
    
    if(p.equals("/api/shop/cart/items")&&m.equals("POST")){String sid=str(b,"sessionId","guest"),pid=str(b,"productId","");int qty=Math.max(1,b.optInt("quantity",1));Cursor exists=d.rawQuery("SELECT qty FROM carts WHERE session=? AND product=?",new String[]{sid,pid});if(exists.moveToFirst()){qty+=exists.getInt(0);exists.close();ContentValues cv=new ContentValues();cv.put("qty",qty);d.update("carts",cv,"session=? AND product=?",new String[]{sid,pid});}else{exists.close();ContentValues cv=new ContentValues();cv.put("session",sid);cv.put("product",pid);cv.put("qty",qty);d.insert("carts",null,cv);}return cart(d,sid);}
    if(p.startsWith("/api/shop/cart/items/")){String item=p.substring(p.lastIndexOf('/')+1),sid=str(b,"sessionId","guest");if(m.equals("DELETE"))d.delete("carts","session=? AND product=?",new String[]{sid,item});else if(m.equals("PATCH")){int qty=b.optInt("quantity",1);if(qty<=0)d.delete("carts","session=? AND product=?",new String[]{sid,item});else{ContentValues v=new ContentValues();v.put("qty",qty);d.update("carts",v,"session=? AND product=?",new String[]{sid,item});}}return cart(d,sid);}
    if(p.startsWith("/api/shop/cart/"))return cart(d,encPath(p.substring(p.lastIndexOf('/')+1)));
    if(p.equals("/api/shop/checkout/quote")){JSONArray items=arr(b,"items");int total=0;JSONArray priced=new JSONArray();for(int i=0;i<items.length();i++){JSONObject it=items.getJSONObject(i);JSONObject prod=record(d,"products",str(it,"productId",""));int price=prod==null?it.optInt("price",0):prod.optInt("price");int qty=Math.max(1,it.optInt("quantity",1));total+=price*qty;priced.put(obj("productId",it.optString("productId"),"price",price,"quantity",qty,"lineTotal",price*qty));}return json(obj("items",priced,"total",total,"totalAmount",total,"currency","KZT"));}
    if(p.equals("/api/shop/orders")&&m.equals("POST")){String oid="RM-"+System.currentTimeMillis();JSONObject order=merge(b,obj("id",oid,"status","new","createdAt",new Date().toString(),"created_at",new Date().toString(),"customer_name",str(b,"customerName","Покупатель"),"total_amount",b.optInt("totalAmount",0),"totalAmount",b.optInt("totalAmount",0)));save(d,"orders",order);String phone=str(b,"phone","");JSONObject customer=obj("id",id(),"name",str(b,"customerName","Покупатель"),"full_name",str(b,"customerName","Покупатель"),"phone",phone,"email",str(b,"email",""),"city",str(b,"city",""),"ordersCount",1,"order_count",1,"total_orders",1,"total_spent",b.optInt("totalAmount",0),"lifetime_value",b.optInt("totalAmount",0),"managerId","","manager_id","","marketing_consent",b.optBoolean("marketingConsent",false),"segment","customer");if(!phone.isEmpty())save(d,"customers",customer);d.insert("outbox",null,values("id",id(),"type","new_order","json",order.toString(),"status","pending"));return json(obj("order",order,"customerAccessToken",str(b,"customerAccessToken",id())));}
    if(p.equals("/api/shop/orders")&&m.equals("GET"))return json(wrap("items",all(d,"orders")));
    if(p.equals("/api/shop/selection-request")&&m.equals("POST")){JSONObject x=merge(b,obj("id",id(),"status","new","createdAt",new Date().toString()));save(d,"selection-requests",x);d.insert("outbox",null,values("id",id(),"type","selection_request","json",x.toString(),"status","pending"));return json(obj("success",true,"request",x));}
    if(p.equals("/api/shop/analytics/event")&&m.equals("POST")){d.insert("events",null,values("id",id(),"json",b.toString()));return json(obj("success",true));}
    if(p.equals("/api/shop/assistant/ask"))return json(obj("answer","Локальный режим предпросмотра: AI-помощник не подключён к внешней модели. Уточните артикул, размер или название товара в поиске каталога.","offline",true));
    if(p.equals("/api/shop/account/request-otp")){String phone=str(b,"phone","");save(d,"otp",obj("id",phone,"code","123456","expiresAt",System.currentTimeMillis()+300000));return json(obj("success",true,"debugCode","123456","message","Код для локального предпросмотра: 123456"));}
    if(p.equals("/api/shop/account/verify-otp")){String phone=str(b,"phone","");JSONObject otp=record(d,"otp",phone);if(otp==null||!str(b,"code","").equals(otp.optString("code"))||otp.optLong("expiresAt",0)<System.currentTimeMillis())return error(401,"Неверный или просроченный код");String token=id()+id();JSONObject account=obj("id",token,"phone",phone,"name","","email","");save(d,"accounts",account);JSONObject existing=null;JSONArray customers=all(d,"customers");for(int ci=0;ci<customers.length();ci++)if(phone.equals(customers.getJSONObject(ci).optString("phone")))existing=customers.getJSONObject(ci);if(existing==null)existing=obj("id",id(),"full_name","Покупатель","name","Покупатель","phone",phone,"email","","city","","total_orders",0,"total_spent",0,"manager_id","","marketing_consent",false,"segment","new");save(d,"customers",existing);return json(obj("success",true,"token",token,"accessToken",token,"customer",obj("phone",phone)));}
    if(p.equals("/api/shop/account/profile")||p.equals("/api/shop/account/orders")||p.equals("/api/shop/account/addresses")||p.equals("/api/shop/account/favorites")){String token=authToken(s);JSONObject acc=record(d,"accounts",token);if(acc==null)return error(401,"Требуется вход");if(p.endsWith("/profile"))return json(obj("customer",acc,"profile",acc));if(p.endsWith("/orders"))return json(wrap("items",ordersForPhone(d,acc.optString("phone"))));if(p.endsWith("/addresses")&&m.equals("POST")){JSONObject a=merge(b,obj("id",id(),"accountId",token));save(d,"addresses",a);return json(obj("address",a));}if(p.endsWith("/favorites")&&m.equals("POST")){JSONObject a=merge(b,obj("id",id(),"accountId",token));save(d,"favorites",a);return json(obj("favorite",a));}return json(wrap("items",byField(d,p.endsWith("/addresses")?"addresses":"favorites","accountId",token)));}
    if(p.startsWith("/api/shop/account/addresses/")||p.startsWith("/api/shop/account/favorites/")){String token=authToken(s),rid=p.substring(p.lastIndexOf('/')+1);JSONObject acc=record(d,"accounts",token);if(acc==null)return error(401,"Требуется вход");d.delete("records","type=? AND id=?",new String[]{p.contains("addresses")?"addresses":"favorites",rid});return json(obj("success",true));}
    if(p.equals("/api/shop/account/marketing/unsubscribe")){String token=authToken(s);JSONObject acc=record(d,"accounts",token);if(acc!=null){acc.put("marketingConsent",false);save(d,"accounts",acc);JSONArray customers=all(d,"customers");for(int ci=0;ci<customers.length();ci++){JSONObject c=customers.getJSONObject(ci);if(acc.optString("phone").equals(c.optString("phone"))){c.put("marketing_consent",false);save(d,"customers",c);}}}return json(obj("success",true,"offline",true));}
    if(p.equals("/api/shop/cart/recovery-contact")){JSONObject recovery=merge(b,obj("id",id(),"created_at",new Date().toString()));save(d,"cart-recovery",recovery);return json(obj("success",true,"offline",true));}
    if(p.startsWith("/api/shop/orders/")&&p.contains("/track")){String oid=p.substring("/api/shop/orders/".length(),p.indexOf("/track"));JSONObject order=record(d,"orders",oid);if(order==null)return error(404,"Заказ не найден");return json(obj("order",order,"events",new JSONArray()));}
    return error(404,"Неизвестный endpoint: "+p);
  }

  Response admin(IHTTPSession s,String p,String m,Map<String,String> q,JSONObject b,SQLiteDatabase d)throws Exception{
    String dev=s.getHeaders().getOrDefault("x-admin-dev-mode","false");String key=s.getHeaders().getOrDefault("x-admin-key","");String auth=s.getHeaders().getOrDefault("authorization","");String bearer=auth.startsWith("Bearer ")?auth.substring(7):"";
    if(!p.equals("/api/admin/shop/session")&&!p.equals("/api/admin/shop/login")&&!"true".equals(dev)&&!"offline-preview-admin".equals(key)&&!"rezo-local-admin-token".equals(bearer))return error(401,"Требуется вход администратора.");
    if(p.equals("/api/admin/shop/session"))return json(obj("success",true,"authenticated",true,"mode","offline-preview","role","admin","permissions",obj("role","admin","products","write","orders","write","settings","write"),"user",obj("id","local-admin","email","admin@local")));
    if(p.equals("/api/admin/shop/login")){if("admin".equals(b.optString("username"))&&"rezo-local-2026".equals(b.optString("password")))return json(obj("success",true,"token","rezo-local-admin-token","role","admin"));return error(401,"Неверный логин или пароль");}
    if(p.equals("/api/admin/shop/products")||p.startsWith("/api/admin/shop/products/")){
      String rid=lastId(p,"products");if(p.equals("/api/admin/shop/products")&&m.equals("GET"))return json(wrap("items",all(d,"products")));
      if(p.equals("/api/admin/shop/products")&&m.equals("POST")){String pid=str(b,"id",id());JSONObject x=normalizeProduct(d,b,pid);save(d,"products",x);history(d,"product",pid,"created",x.optString("title"));return json(obj("success",true,"product",x));}
      if(!rid.isEmpty()&&m.equals("GET"))return json(itemWrap("product",record(d,"products",rid)));
      if(!rid.isEmpty()&&(m.equals("PATCH")||m.equals("PUT"))){JSONObject old=record(d,"products",rid);if(old==null)return error(404,"Товар не найден");JSONObject x=normalizeProduct(d,merge(old,b),rid);save(d,"products",x);history(d,"product",rid,"updated",x.optString("title"));return json(obj("success",true,"product",x));}
      if(!rid.isEmpty()&&m.equals("DELETE")){JSONObject x=record(d,"products",rid);if(x==null)return error(404,"Товар не найден");x.put("isActive",false);x.put("publicationStatus","archived");save(d,"products",x);history(d,"product",rid,"archived",x.optString("title"));return json(obj("success",true));}
    }
    if(p.equals("/api/admin/shop/categories")||p.startsWith("/api/admin/shop/categories/")){
      String rid=lastId(p,"categories");if(p.equals("/api/admin/shop/categories")&&m.equals("GET"))return json(wrap("items",all(d,"categories")));
      if(p.equals("/api/admin/shop/categories")&&m.equals("POST")){b.put("id",str(b,"id",id()));save(d,"categories",b);history(d,"category",b.optString("id"),"created",b.optString("title"));return json(obj("success",true,"category",b));}
      if(!rid.isEmpty()&&(m.equals("PATCH")||m.equals("PUT"))){JSONObject x=merge(record(d,"categories",rid),b);x.put("id",rid);save(d,"categories",x);history(d,"category",rid,"updated",x.optString("title"));return json(obj("success",true,"category",x));}
      if(!rid.isEmpty()&&m.equals("DELETE")){JSONObject x=record(d,"categories",rid);if(x!=null){x.put("isActive",false);save(d,"categories",x);}history(d,"category",rid,"archived","Категория");return json(obj("success",true));}
    }
    if(p.equals("/api/admin/shop/orders")&&m.equals("GET")){JSONArray a=all(d,"orders");String st=q.getOrDefault("status","");if(!st.isEmpty()){JSONArray o=new JSONArray();for(int i=0;i<a.length();i++)if(st.equals(a.getJSONObject(i).optString("status")))o.put(a.getJSONObject(i));a=o;}return json(wrap("items",a));}
    if(p.matches("/api/admin/shop/orders/[^/]+/status")&&m.equals("PATCH")){String oid=p.split("/")[5];JSONObject x=record(d,"orders",oid);if(x==null)return error(404,"Заказ не найден");x.put("status",b.optString("status","new"));save(d,"orders",x);history(d,"order",oid,"status_changed",oid);return json(obj("success",true,"order",x));}
    if(p.equals("/api/admin/shop/customers")&&m.equals("GET")){JSONArray src=all(d,"customers"),out=new JSONArray();String query=q.getOrDefault("q","").toLowerCase();for(int i=0;i<src.length();i++){JSONObject c=src.getJSONObject(i);String hay=(c.optString("full_name")+" "+c.optString("name")+" "+c.optString("phone")+" "+c.optString("email")).toLowerCase();if(query.isEmpty()||hay.contains(query))out.put(c);}return json(wrap("items",out));}
    if(p.startsWith("/api/admin/shop/customers/")){String[] z=p.split("/");String cid=z[5];JSONObject x=record(d,"customers",cid);if(x==null)return error(404,"Клиент не найден");if(z.length==6&&m.equals("GET"))return json(obj("customer",x,"notes",byField(d,"customer-notes","customerId",cid),"orders",ordersForPhone(d,x.optString("phone"))));if(p.endsWith("/manager")){x.put("managerId",b.optString("managerId",""));x.put("manager_id",b.optString("managerId",""));save(d,"customers",x);return json(obj("success",true,"customer",x));}if(p.endsWith("/notes")){JSONObject n=merge(b,obj("id",id(),"customerId",cid,"createdAt",new Date().toString(),"created_at",new Date().toString(),"created_by","Локальный администратор"));save(d,"customer-notes",n);return json(obj("success",true,"note",n));}}
    if(p.equals("/api/admin/shop/settings")&&m.equals("GET"))return json(obj("settings",record(d,"settings","store")));
    if(p.equals("/api/admin/shop/settings")&&(m.equals("PUT")||m.equals("PATCH"))){JSONObject x=merge(record(d,"settings","store"),b);x.put("id","store");Db.put(d,"settings","store",x);history(d,"settings","store","updated","Настройки магазина");return json(obj("success",true,"settings",x));}
    if(p.equals("/api/admin/shop/pages")&&m.equals("GET"))return json(wrap("items",all(d,"pages")));
    if(p.equals("/api/admin/shop/pages")&&(m.equals("POST")||m.equals("PATCH"))||p.startsWith("/api/admin/shop/pages/")&&(m.equals("PATCH")||m.equals("PUT"))){String rid=lastId(p,"pages");if(rid.isEmpty())rid=str(b,"id",id());b.put("id",rid);save(d,"pages",b);history(d,"page",rid,"saved",b.optString("title"));return json(obj("success",true,"page",b));}
    if(p.startsWith("/api/admin/shop/pages/")&&m.equals("DELETE")){String rid=lastId(p,"pages");JSONObject x=record(d,"pages",rid);if(x!=null){x.put("status","archived");save(d,"pages",x);}return json(obj("success",true));}
    if(p.equals("/api/admin/shop/channels")&&m.equals("GET"))return json(wrap("items",all(d,"channels")));
    if(p.startsWith("/api/admin/shop/channels/")&&(m.equals("PUT")||m.equals("PATCH"))){String rid=lastId(p,"channels");JSONObject x=merge(record(d,"channels",rid),b);x.put("id",rid);save(d,"channels",x);return json(obj("success",true,"channel",x));}
    if(p.equals("/api/admin/shop/selection-requests")&&m.equals("GET"))return json(wrap("items",all(d,"selection-requests")));
    if(p.startsWith("/api/admin/shop/selection-requests/")&&m.equals("PATCH")){String rid=lastId(p,"selection-requests");JSONObject x=record(d,"selection-requests",rid);if(x==null)return error(404,"Заявка не найдена");x.put("status",b.optString("status","new"));save(d,"selection-requests",x);return json(obj("success",true,"request",x));}
    if(p.equals("/api/admin/shop/analytics")){JSONArray ev=new JSONArray();Cursor c=d.rawQuery("SELECT json FROM events ORDER BY created DESC",null);int views=0,cartAdds=0,selection=all(d,"selection-requests").length();while(c.moveToNext()){JSONObject e=parse(c.getString(0));String type=e.optString("eventType",e.optString("event_type",""));if(type.contains("view"))views++;if(type.contains("cart"))cartAdds++;}c.close();ev.put(obj("event_type","product_view","total",views));ev.put(obj("event_type","add_to_cart","total",cartAdds));ev.put(obj("event_type","selection_request","total",selection));return json(obj("events",ev,"totals",obj("events",views+cartAdds+selection,"product_views",views,"add_to_cart",cartAdds,"selection_requests",selection,"sessions",0),"orders",all(d,"orders"),"productsCount",all(d,"products").length(),"customersCount",all(d,"customers").length(),"offline",true));}
    if(p.equals("/api/admin/shop/history"))return json(wrap("items",all(d,"history")));
    if(p.equals("/api/admin/shop/automation/segments")){String seg=q.getOrDefault("segment","all");JSONArray customers=all(d,"customers");return json(obj("segment",seg,"items",customers,"count",customers.length(),"offline",true));}
    if(p.equals("/api/admin/shop/automation/tasks")&&m.equals("GET")){JSONArray tasks=all(d,"automation-tasks");String st=q.getOrDefault("status","");if(!st.isEmpty()){JSONArray filtered=new JSONArray();for(int i=0;i<tasks.length();i++)if(st.equals(tasks.getJSONObject(i).optString("status")))filtered.put(tasks.getJSONObject(i));tasks=filtered;}return json(wrap("items",tasks));}
    if(p.startsWith("/api/admin/shop/automation/tasks/")&&m.equals("PATCH")){String rid=lastId(p,"tasks");JSONObject x=record(d,"automation-tasks",rid);if(x==null)return error(404,"Задача не найдена");x.put("status",b.optString("status","open"));save(d,"automation-tasks",x);return json(obj("success",true,"task",x));}
    if(p.equals("/api/admin/shop/media")&&m.equals("POST")){String mid=id(),data=str(b,"dataBase64","");if(data.contains(","))data=data.substring(data.indexOf(',')+1);ContentValues v=values("id",mid,"filename",str(b,"filename","upload"),"mime",str(b,"mimeType","application/octet-stream"),"data",data);d.insert("media",null,v);JSONObject asset=obj("id",mid,"url","/api/shop/media/"+mid,"filename",str(b,"filename","upload"));return json(obj("success",true,"asset",asset));}
    if(p.equals("/api/admin/shop/imports")&&m.equals("GET"))return json(wrap("items",all(d,"imports")));
    if(p.equals("/api/admin/shop/imports/preview")&&m.equals("POST")){JSONArray rows=arr(b,"rows");JSONObject batch=obj("id",id(),"status","preview","rows",rows,"counts",obj("total",rows.length(),"create",rows.length(),"update",0,"duplicate",0,"invalid",0,"warnings",0),"sourcePlatform",b.optString("sourcePlatform","kaspi"));save(d,"imports",batch);return json(obj("success",true,"batch",batch));}
    if(p.startsWith("/api/admin/shop/imports/")&&!p.endsWith("/approve")&&m.equals("GET")){String iid=lastId(p,"imports");JSONObject batch=record(d,"imports",iid);return batch==null?error(404,"Импорт не найден"):json(obj("batch",batch));}
    if(p.startsWith("/api/admin/shop/imports/")&&p.endsWith("/approve")&&m.equals("POST")){String[] z=p.split("/");String iid=z[5];JSONObject batch=record(d,"imports",iid);if(batch==null)return error(404,"Импорт не найден");JSONArray rows=batch.optJSONArray("rows");int created=0;if(rows!=null){for(int ri=0;ri<rows.length();ri++){JSONObject row=rows.optJSONObject(ri);if(row==null)continue;JSONObject product=row.optJSONObject("normalized_payload");if(product==null)product=row;if(product.optString("title","").trim().isEmpty())continue;String pid=str(product,"id",id());JSONObject normalized=normalizeProduct(d,product,pid);if(!normalized.has("publicationStatus"))normalized.put("publicationStatus","draft");save(d,"products",normalized);created++;}}batch.put("status","approved");batch.put("createdProducts",created);save(d,"imports",batch);return json(obj("success",true,"batch",batch,"createdProducts",created));}
    if(p.equals("/api/admin/shop/imports/category-mappings")&&m.equals("PUT")){String mid=str(b,"sourcePlatform","kaspi")+":"+str(b,"sourceCategory","");save(d,"category-mappings",merge(b,obj("id",mid)));return json(obj("success",true,"mapping",record(d,"category-mappings",mid)));}
    return error(404,"Неизвестный admin endpoint: "+p);
  }

  Response cart(SQLiteDatabase d,String sid)throws Exception{
    Cursor c=d.rawQuery("SELECT product,qty FROM carts WHERE session=?",new String[]{sid});JSONArray items=new JSONArray();int total=0,count=0;
    while(c.moveToNext()){String pid=c.getString(0);int qty=c.getInt(1);JSONObject prod=record(d,"products",pid);if(prod==null)continue;int price=prod.optInt("price");JSONObject item=obj("id",pid,"productId",pid,"slug",prod.optString("slug"),"title",prod.optString("title"),"sku",prod.optString("sku"),"price",price,"quantity",qty,"lineTotal",price*qty,"product",prod);items.put(item);total+=price*qty;count+=qty;}c.close();
    return json(obj("sessionId",sid,"items",items,"totalAmount",total,"itemCount",count,"total",total));
  }
  int countProducts(SQLiteDatabase d,String cat){JSONArray a=all(d,"products");int n=0;for(int i=0;i<a.length();i++)if(cat.equals(a.optJSONObject(i).optString("categoryId")))n++;return n;}
  JSONArray byField(SQLiteDatabase d,String type,String field,String value){JSONArray src=all(d,type),out=new JSONArray();for(int i=0;i<src.length();i++){JSONObject x=src.optJSONObject(i);if(value.equals(x.optString(field)))out.put(x);}return out;}
  JSONArray ordersForPhone(SQLiteDatabase d,String phone){JSONArray src=all(d,"orders"),out=new JSONArray();for(int i=0;i<src.length();i++){JSONObject x=src.optJSONObject(i);if(phone.equals(x.optString("phone")))out.put(x);}return out;}
  String authToken(IHTTPSession s){String h=s.getHeaders().getOrDefault("authorization","");return h.startsWith("Bearer ")?h.substring(7):"";}
  String lastId(String p,String type){String prefix="/api/admin/shop/"+type+"/";return p.startsWith(prefix)?dec(p.substring(prefix.length()).split("/")[0]):"";}
  ContentValues values(String... a){ContentValues v=new ContentValues();for(int i=0;i<a.length;i+=2)v.put(a[i],a[i+1]);return v;}
}
