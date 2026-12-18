import { RouterProvider } from "react-router";
import { router } from "./app.routes.jsx";
import { InterviewProvider } from "./features/interview/interview.context.jsx";
import { Toaster } from "react-hot-toast";
function App() {
  return (
    <InterviewProvider>
      <RouterProvider router={router} />
      <Toaster
        position="bottom-right"
        toastOptions={{
          duration: 2500,
          style: {
            background: "#1f2937",
            color: "#ffffff",
            border: "1px solid #374151",
          },
        }}
      />
    </InterviewProvider>
  );
}

export default App;
